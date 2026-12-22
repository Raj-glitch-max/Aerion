/**
 * §17 AERION Worker: serves the static site (Workers static assets, dist/client) and handles
 * POST /api/audit, POST /api/contact, POST /api/careers/apply and POST /api/e. Two crons (Release
 * 2 §3.5): every 15 minutes unsent notifications are retried, and once a day expired rows are
 * purged.
 *
 * Forms answer JSON when the client asks for it (`Accept: application/json`, the §8.13 morph):
 * `200 {ok:true}`, `400 {field, message}`, `429`, `500`. A native no-JS POST gets a 303 back to
 * its page: `?sent=1#…-sent` on success, `?error=<field>#…-error` otherwise (D-095).
 */
import { handleApply, purgeApplications } from './careers';
import type { Ctx, Env, Fetch } from './env';
import { json, redirect, wantsJson } from './http';
import { relayMailer } from './mail/relay';
import { deliver, type NoticeTable } from './notify';
import { retryNotices } from './retry';
import { ROLES } from './roles.generated';
import { insert, purge, verifyTurnstile } from './services';
import { SOURCES, validateAudit, validateContact, type Fields, type Invalid } from './validate';
import { cleanEvent } from './events';

const DAY = 86_400_000;
/** event rows hold no personal data; kept 13 months for year-on-year comparison (D-095) */
const EVENT_DAYS = 395;
const HONEYPOT = 'company_site';
/** the `triggers.crons` in wrangler.jsonc, one per job */
export const CRON_RETRY = '*/15 * * * *';
export const CRON_PURGE = '0 3 * * *';

async function readFields(req: Request): Promise<Fields | null> {
  const ct = req.headers.get('Content-Type') ?? '';
  try {
    if (ct.includes('application/json')) return (await req.json()) as Fields;
    if (ct.includes('form')) {
      const fd = await req.formData();
      const out: Fields = {};
      fd.forEach((v, k) => {
        if (typeof v === 'string') out[k] = v;
      });
      return out;
    }
  } catch {
    return null;
  }
  return null;
}

/** FA §3 item 9: form rows are deleted after 12 months, an internal default (D-099) */
export const RETENTION_DEFAULT_DAYS = 365;
const deleteAfter = (env: Env, now: Date) => {
  const n = Number(env.RETENTION_DAYS);
  const days = Number.isFinite(n) && n > 0 ? n : RETENTION_DEFAULT_DAYS;
  return new Date(now.getTime() + days * DAY).toISOString();
};

interface FormSpec {
  table: NoticeTable;
  anchor: string;
  validate: (f: Fields) => { ok: true; row: object } | Invalid;
}
const FORMS: Record<string, FormSpec> = {
  '/api/audit': {
    table: 'audit_requests',
    anchor: 'audit',
    validate: validateAudit,
  },
  '/api/contact': {
    table: 'contact_messages',
    anchor: 'contact',
    validate: validateContact,
  },
};

export async function handleForm(
  req: Request,
  env: Env,
  ctx: Ctx,
  fetch: Fetch,
  now: Date,
): Promise<Response> {
  const spec = FORMS[new URL(req.url).pathname];
  if (!spec) return json(404, { ok: false });
  const script = wantsJson(req);
  const fields = await readFields(req);
  const page = SOURCES[typeof fields?.['source'] === 'string' ? fields['source'] : ''] ?? '/';
  const back = (q: string) =>
    redirect(`${page}?${q}#${spec.anchor}-${q.startsWith('sent') ? 'sent' : 'error'}`);
  const fail = (status: number, field: string, message: string) =>
    script
      ? json(status, { ok: false, field, message })
      : back(`error=${encodeURIComponent(field)}`);

  if (!fields) return fail(400, 'form', 'Could not read the form.');
  const ip = req.headers.get('CF-Connecting-IP') ?? '';

  // §17.1 rate limit, per IP
  if (env.FORM_LIMITER) {
    const { success } = await env.FORM_LIMITER.limit({ key: `${spec.anchor}:${ip}` });
    if (!success) return fail(429, 'form', 'Too many tries. Please wait a few minutes.');
  }
  // honeypot: bots that fill it get a normal-looking success and nothing is stored
  if (typeof fields[HONEYPOT] === 'string' && fields[HONEYPOT] !== '') {
    return script ? json(200, { ok: true }) : back('sent=1');
  }

  const v = spec.validate(fields);
  if (!v.ok) return fail(400, v.field, v.message);

  // Turnstile (§17.1). A no-JS post cannot carry a token: it is kept, but marked for review.
  const token = String(fields['turnstileToken'] ?? fields['cf-turnstile-response'] ?? '');
  let status = 'new';
  if (token) {
    if (!env.TURNSTILE_SECRET) return fail(500, 'form', 'Not configured.');
    if (!(await verifyTurnstile(fetch, env.TURNSTILE_SECRET, token, ip)))
      return fail(400, 'form', 'Please try again.');
  } else if (script && env.TURNSTILE_SECRET) {
    return fail(400, 'form', 'Please try again.');
  } else {
    status = 'unverified';
  }

  // saved first, then mailed after the reply: a mail failure is recorded on the row, never shown
  const row = {
    ...v.row,
    id: crypto.randomUUID(),
    status,
    delete_after: deleteAfter(env, now),
  };
  if (!(await insert(fetch, env, spec.table, row))) return fail(500, 'form', 'Could not save.');
  ctx.waitUntil(deliver(fetch, env, relayMailer(fetch, env), spec.table, row, now));
  return script ? json(200, { ok: true }) : back('sent=1');
}

export async function handleEvent(
  req: Request,
  env: Env,
  fetch: Fetch,
  now: Date,
): Promise<Response> {
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new Response(null, { status: 204 });
  }
  const ev = cleanEvent(body);
  if (ev)
    await insert(fetch, env, 'events', {
      ...ev,
      delete_after: new Date(now.getTime() + EVENT_DAYS * DAY).toISOString(),
    });
  // beacons ignore the reply; 204 either way so nothing about validity leaks
  return new Response(null, { status: 204 });
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/')) {
      if (req.method !== 'POST') return json(405, { ok: false });
      const f: Fetch = (i, init) => fetch(i, init);
      const now = new Date();
      if (pathname === '/api/e') return handleEvent(req, env, f, now);
      if (pathname === '/api/careers/apply')
        return handleApply(req, env, ctx, f, relayMailer(f, env), now, ROLES);
      return handleForm(req, env, ctx, f, now);
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
  },
  async scheduled(job: { cron: string }, env: Env, ctx: Ctx): Promise<void> {
    const f: Fetch = (i, init) => fetch(i, init);
    const now = new Date();
    if (job.cron === CRON_RETRY) ctx.waitUntil(retryNotices(f, env, relayMailer(f, env), now));
    if (job.cron === CRON_PURGE) {
      ctx.waitUntil(purge(f, env, now));
      ctx.waitUntil(purgeApplications(f, env, now));
    }
  },
};
