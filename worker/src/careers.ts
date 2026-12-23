/**
 * Release 2 §3.5 POST /api/careers/apply: one job application. Nothing is stored until every check
 * has passed, and mail goes out after the reply.
 *
 * A form sent by script gets `200 {ok:true}` or `{ok:false, errors:{<field>: <code>}}`; the page
 * holds the text for each code. A browser that sent the form itself gets a 303 to /careers/applied,
 * or back to the page as `?error=<code>#apply-<code>`.
 */
import careers from '../../content/careers.json' with { type: 'json' };
import {
  HEAD_BYTES,
  HONEYPOT,
  OPEN_SLUG,
  email,
  firstCode,
  line,
  link,
  phone,
  text,
  validate,
  type Application,
  type Ask,
  type Code,
  type Field,
} from '../../src/lib/careers-schema';
import type { Ctx, Env, Fetch } from './env';
import { json, redirect, wantsJson } from './http';
import type { Mailer, MailReason, MailResult } from './mail/types';
import { MAX_ATTEMPTS } from './notify';
import { BACKGROUND, erase, insert, rows, select, update, verifyTurnstile } from './services';
import { remove, signedUrl, upload } from './storage';

export const TABLE = 'career_applications';
const HOUR = 3_600_000;
/** the 2 MiB resume, the other fields and the multipart framing */
const BODY_MAX = 3 * 1024 * 1024;
const PER_HOUR = 3;

/** Published roles by slug. The build writes the real one (roles.generated.ts). */
export type Roles = Readonly<Record<string, { title: string; asks: readonly Ask[] }>>;

export interface ApplicationRow extends Record<string, unknown> {
  id: string;
  created_at: string;
  role_slug: string;
  role_title: string;
  area: string | null;
  name: string;
  email: string;
  link: string | null;
  resume_path: string | null;
  message: string;
  phone?: string | null;
  city?: string | null;
  college?: string | null;
  course?: string | null;
  study_year?: string | null;
  portfolio?: string | null;
  skills?: string | null;
  availability?: string | null;
  notified_at?: string | null;
  confirmed_at?: string | null;
  notify_attempts?: number;
}

type Problems = Partial<Record<Field | 'form' | 'turnstile', Code>>;

/** The body as form data, 'large' past BODY_MAX (counted when no length was sent), or null. */
async function readForm(req: Request): Promise<FormData | 'large' | null> {
  const size = Number(req.headers.get('Content-Length') ?? NaN);
  if (size > BODY_MAX) return 'large';
  try {
    if (Number.isFinite(size) || !req.body) return await req.formData();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let total = 0;
    for await (const part of req.body as unknown as AsyncIterable<Uint8Array<ArrayBuffer>>) {
      total += part.byteLength;
      if (total > BODY_MAX) return 'large';
      parts.push(part);
    }
    const headers = { 'Content-Type': req.headers.get('Content-Type') ?? '' };
    return await new Response(new Blob(parts), { headers }).formData();
  } catch {
    return null;
  }
}

/** One person on IPv6 has a whole /64, so its first four groups stand for the address. */
function network(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.split('::');
  const left = head.split(':').filter(Boolean);
  const right = (tail ?? '').split(':').filter(Boolean);
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill('0'), ...right].slice(0, 4);
  return groups.map((g) => parseInt(g, 16).toString(16)).join(':');
}
/** §3.5 step 6: enough to count applications per connection, and not the address itself */
export async function ipHash(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(network(ip) + salt);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 12 calendar months, as the privacy page says */
const monthsLater = (now: Date): string => {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() + careers.data.retentionMonths);
  return d.toISOString();
};

/** Our own page the form was sent from: the role in the form, else the address it came from. */
function sentFrom(req: Request, slug: string, roles: Roles): string {
  if (slug === OPEN_SLUG || Object.hasOwn(roles, slug)) return `/careers/${slug}`;
  try {
    const from = new URL(req.headers.get('Referer') ?? '');
    const path = /^\/careers\/[a-z0-9-]+$/.exec(from.pathname)?.[0];
    return (from.origin === new URL(req.url).origin && path) || '/careers';
  } catch {
    return '/careers';
  }
}

export async function handleApply(
  req: Request,
  env: Env,
  ctx: Ctx,
  fetch: Fetch,
  mailer: Mailer,
  now: Date,
  roles: Roles,
): Promise<Response> {
  const script = wantsJson(req);
  const done = () => (script ? json(200, { ok: true }) : redirect('/careers/applied'));
  let slug = '';
  const fail = (status: number, errors: Problems) => {
    if (script) return json(status, { ok: false, errors });
    const code = errors.form ?? firstCode(errors);
    return redirect(`${sentFrom(req, slug, roles)}?error=${code}#apply-${code}`);
  };

  // 1, 2: the shape of the request, and that it comes from this site
  if (!/^multipart\/form-data\b/i.test(req.headers.get('Content-Type') ?? ''))
    return json(415, { ok: false, errors: { form: 'generic' } });
  if (req.headers.get('Origin') !== new URL(req.url).origin)
    return json(403, { ok: false, errors: { form: 'generic' } });
  const data = await readForm(req);
  if (data === 'large') return fail(413, { resume: 'resumeSize' });
  if (!data) return fail(400, { form: 'generic' });
  const of = (name: string) => {
    const v = data.get(name);
    return typeof v === 'string' ? v : '';
  };

  // 3: a bot that fills the hidden field sees a normal success
  if (of(HONEYPOT)) return done();

  // 4: the same rules as the form
  slug = of('role');
  const file = data.get('resume');
  // a browser sends an empty, nameless file when none was chosen
  const pdf = file && typeof file !== 'string' && (file.size > 0 || file.name) ? file : null;
  const application: Application = {
    role: slug,
    name: of('name'),
    email: of('email'),
    area: of('area'),
    link: of('link'),
    message: of('message'),
    consent: of('consent') !== '',
    resume: pdf && {
      size: pdf.size,
      type: pdf.type,
      head: new Uint8Array(await pdf.slice(0, HEAD_BYTES).arrayBuffer()),
    },
    phone: of('phone'),
    city: of('city'),
    college: of('college'),
    course: of('course'),
    year: of('year'),
    portfolio: of('portfolio'),
    skills: of('skills'),
    availability: of('availability'),
    unpaid: of('unpaid') !== '',
  };
  const role = Object.hasOwn(roles, slug) ? roles[slug] : undefined;
  const asks = role?.asks ?? [];
  const { slug: openSlug, title: openTitle, areas } = careers.openApplication;
  const errors = validate(application, {
    areas,
    years: careers.form.years,
    roles: Object.keys(roles),
    asks,
  });
  if (Object.keys(errors).length) return fail(422, errors);

  // 5: a browser without JavaScript cannot run Turnstile; the limits below still hold for it
  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  const token = of('cf-turnstile-response');
  const { TURNSTILE_SECRET: secret, IP_HASH_SALT: salt } = env;
  if (!secret || !salt) {
    console.error(`careers: ${secret ? 'IP_HASH_SALT' : 'TURNSTILE_SECRET'} is not set`);
    return fail(500, { form: 'generic' });
  }
  if ((script || token) && !(token && (await verifyTurnstile(fetch, secret, token, ip))))
    return fail(422, { turnstile: 'generic' });

  // 6, 7: three an hour per connection, and one per person and role a day
  if (env.FORM_LIMITER && !(await env.FORM_LIMITER.limit({ key: `careers:${ip}` })).success)
    return fail(429, { form: 'rate' });
  const hash = await ipHash(ip, salt);
  const address = email(application.email);
  const since = (ms: number) =>
    `created_at=gt.${encodeURIComponent(new Date(now.getTime() - ms).toISOString())}`;
  const [recent, before] = await Promise.all([
    rows(fetch, env, `${TABLE}?select=id&ip_hash=eq.${hash}&${since(HOUR)}&limit=${PER_HOUR}`),
    rows(
      fetch,
      env,
      `${TABLE}?select=id&email=eq.${encodeURIComponent(address)}&role_slug=eq.${slug}&${since(24 * HOUR)}&limit=1`,
    ),
  ]);
  if (!recent || !before) return fail(500, { form: 'generic' });
  if (recent.length >= PER_HOUR) return fail(429, { form: 'rate' });
  if (before.length) return done();

  // 8, 9: the resume first, then the row that points to it
  const id = crypto.randomUUID();
  const path = pdf ? `${id}.pdf` : null;
  if (pdf && path && !(await upload(fetch, env, path, pdf))) return fail(502, { form: 'generic' });
  const row: ApplicationRow = {
    id,
    created_at: now.toISOString(),
    delete_after: monthsLater(now),
    role_slug: slug,
    role_title: slug === openSlug ? openTitle : (role?.title ?? slug),
    area: slug === openSlug ? application.area : null,
    name: line(application.name),
    email: address,
    link: link(application.link) || null,
    resume_path: path,
    message: text(application.message),
    consent_at: now.toISOString(),
    ip_hash: hash,
    ...(asks.includes('student') && {
      phone: phone(of('phone')),
      city: line(of('city')),
      college: line(of('college')),
      course: line(of('course')),
      study_year: of('year'),
      portfolio: link(of('portfolio')) || null,
      skills: text(of('skills')),
      availability: line(of('availability')),
    }),
    ...(asks.includes('unpaid') && { unpaid_ack_at: now.toISOString() }),
  };
  if (!(await save(fetch, env, row))) {
    if (path) await remove(fetch, env, [path]);
    return fail(500, { form: 'generic' });
  }

  // 10, 11: the person has their answer; the mail follows
  ctx.waitUntil(deliverApplication(fetch, env, mailer, row, now));
  return done();
}

/** Stores the row. When the answer was lost on the way, its id tells if it was stored after all. */
async function save(fetch: Fetch, env: Env, row: ApplicationRow): Promise<boolean> {
  if (await insert(fetch, env, TABLE, row, BACKGROUND)) return true;
  return !!(await rows(fetch, env, `${TABLE}?select=id&id=eq.${row.id}&limit=1`))?.length;
}

const received = (iso: string) =>
  `${new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso))} IST`;

/** The founders' mail, laid out as in §3.5. */
export const applicationMail = (row: ApplicationRow, resume: string) => ({
  subject: `[AERION Careers] ${row.role_title}: ${row.name}`,
  text: [
    'New application',
    '',
    `Role:      ${row.role_title}`,
    `Name:      ${row.name}`,
    `Email:     ${row.email}`,
    ...(row.college
      ? [
          `Phone:     ${row.phone ?? ''}`,
          `City:      ${row.city ?? ''}`,
          `College:   ${row.college}`,
          `Course:    ${row.course ?? ''}, ${row.study_year ?? ''}`,
          `Available: ${row.availability ?? ''}`,
        ]
      : []),
    `Link:      ${row.link ?? 'none'}`,
    ...(row.portfolio ? [`Portfolio: ${row.portfolio}`] : []),
    ...(row.area ? [`Area:      ${row.area}`] : []),
    `Resume:    ${resume}`,
    `Received:  ${received(row.created_at)}`,
    `Reference: ${row.id}`,
    '',
    'Message',
    row.message,
    ...(row.skills ? ['', 'Skills and experience', row.skills] : []),
  ].join('\n'),
});

/** Tells the founders, with a link to the resume that works for seven days. */
async function notify(
  fetch: Fetch,
  env: Env,
  mailer: Mailer,
  row: ApplicationRow,
): Promise<MailResult> {
  const to = env.NOTIFY_CAREERS_TO;
  if (!to) return { ok: false, reason: 'not_configured' };
  let resume = 'none';
  if (row.resume_path) {
    const url = await signedUrl(fetch, env, row.resume_path);
    // a later try may get the link; the last one goes out without it, so nobody is missed
    if (!url && (row.notify_attempts ?? 0) + 1 < MAX_ATTEMPTS)
      return { ok: false, reason: 'error' };
    resume = url
      ? `${url} (expires in 7 days)`
      : `${row.resume_path} in the private resumes bucket (the link could not be made)`;
  }
  return mailer.send({
    kind: 'notify',
    id: row.id,
    to,
    ...applicationMail(row, resume),
    replyTo: row.email,
  });
}

/**
 * Sends what a row still misses, the founders' mail and the applicant's confirmation, and writes
 * the outcome to it. A failure adds one attempt and its reason; the retry job sends again. When
 * the relay is not set up yet, the reason is stored and no attempt is spent. Never throws.
 */
export async function deliverApplication(
  fetch: Fetch,
  env: Env,
  mailer: Mailer,
  row: ApplicationRow,
  now: Date,
): Promise<number> {
  const patch: Record<string, unknown> = {};
  const failed: MailReason[] = [];
  let sent = 0;
  const record = (field: 'notified_at' | 'confirmed_at', r: MailResult) => {
    if (r.ok) {
      patch[field] = now.toISOString();
      sent += 1;
    } else failed.push(r.reason);
  };
  if (!row.notified_at) record('notified_at', await notify(fetch, env, mailer, row));
  if (!row.confirmed_at)
    record(
      'confirmed_at',
      await mailer.send({
        kind: 'confirm',
        // the relay drops a repeated id, and the founders' mail has this row's
        id: `${row.id}-confirm`,
        to: row.email,
        name: row.name,
        role: row.role_slug === OPEN_SLUG ? '' : row.role_title,
      }),
    );
  patch['notify_error'] = failed[0] ?? null;
  if (failed.some((r) => r !== 'not_configured'))
    patch['notify_attempts'] = (row.notify_attempts ?? 0) + 1;
  await update(fetch, env, TABLE, row.id, patch);
  return sent;
}

/** a day brings fewer than this: the mail account can confirm about 50 applications a day */
const PURGE_BATCH = 100;

/**
 * §3.5 daily: deletes applications past `delete_after`, each resume before its row. The row is the
 * only record of the file, so when the files cannot be deleted the rows stay for the next run.
 */
export async function purgeApplications(fetch: Fetch, env: Env, now: Date): Promise<number> {
  const expired = await select<Pick<ApplicationRow, 'id' | 'resume_path'>>(
    fetch,
    env,
    `${TABLE}?select=id,resume_path&delete_after=lt.${encodeURIComponent(now.toISOString())}&limit=${PURGE_BATCH}`,
  );
  if (!expired.length) return 0;
  const files = expired.flatMap((r) => r.resume_path ?? []);
  if (!(await remove(fetch, env, files))) {
    console.error('careers: expired resumes were not deleted, so their rows are kept');
    return 0;
  }
  const ids = expired.map((r) => r.id).join(',');
  return (await erase(fetch, env, `${TABLE}?id=in.(${ids})`)) ? expired.length : 0;
}
