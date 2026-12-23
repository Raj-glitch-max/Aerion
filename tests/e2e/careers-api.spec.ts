import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  AVAILABILITY,
  LINK_MAX,
  MESSAGE,
  NAME,
  RESUME_MAX,
  SHORT,
  SKILLS,
} from '../../src/lib/careers-schema';
import { handleApply, purgeApplications, type Roles } from '../../worker/src/careers';
import type { Env, Fetch } from '../../worker/src/env';
import worker from '../../worker/src/index';
import type { MailMessage, MailResult } from '../../worker/src/mail/types';
import { retryNotices } from '../../worker/src/retry';

// Release 2 §3.5, §7.4: the application endpoint, its mail, the retry and the purge. The backend
// is a small stand-in that stores rows and files and answers the same queries Supabase would.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'pure logic: run once');
});

const SITE = 'https://site.test';
const NOW = new Date('2026-12-22T10:00:00Z');
const ROLES: Roles = {
  'frontend-developer': { title: 'Frontend Developer', asks: [] },
  'operations-associate': { title: 'Operations Associate', asks: [] },
  'content-lead': { title: 'Content Lead', asks: [] },
  'research-intern': { title: 'Research Intern', asks: ['student', 'unpaid'] },
};
const UUID = /^[0-9a-f-]{36}$/;
const pdf = (size = 900, head = '%PDF-1.7\n') =>
  new File([head, new Uint8Array(size - head.length)], 'Asha Rao final CV.pdf', {
    type: 'application/pdf',
  });

type Row = Record<string, string | number | null>;
type Part = 'turnstile' | 'read' | 'insert' | 'reply' | 'upload' | 'delete' | 'sign';

/** `down` lists the calls that fail; `reply` stores the row and loses the answer. */
function backend(mailResult: MailResult = { ok: true }) {
  const rows: Row[] = [];
  const files = new Map<string, Blob>();
  const mail: MailMessage[] = [];
  const calls: string[] = [];
  const down = new Set<Part>();
  const waits: Promise<unknown>[] = [];
  const state = { mailResult };

  /** the PostgREST operators the Worker uses */
  const holds = (r: Row, key: string, value: string): boolean => {
    const [op = '', ...rest] = value.split('.');
    const v = rest.join('.');
    const cell = r[key] ?? null;
    if (op === 'eq') return String(cell) === v;
    if (op === 'gt') return cell !== null && Date.parse(String(cell)) > Date.parse(v);
    if (op === 'lt')
      return typeof cell === 'number' ? cell < Number(v) : Date.parse(String(cell)) < Date.parse(v);
    if (op === 'is') return cell === null;
    if (op === 'in') return v.slice(1, -1).split(',').includes(String(cell));
    throw new Error(`unknown filter ${key}=${value}`);
  };
  const query = (u: URL) => {
    const found = rows.filter((r) =>
      [...u.searchParams].every(([k, v]) => {
        if (['select', 'limit', 'order'].includes(k)) return true;
        if (k !== 'or') return holds(r, k, v);
        return v
          .slice(1, -1)
          .split(',')
          .some((c) => holds(r, c.split('.')[0] ?? '', c.split('.').slice(1).join('.')));
      }),
    );
    return found.slice(0, Number(u.searchParams.get('limit') ?? found.length));
  };

  const fetch: Fetch = async (url, init) => {
    const u = new URL(url);
    const method = init?.method ?? 'GET';
    const body = init?.body;
    const ok = (data: unknown = {}) => Response.json(data);
    const no = () => new Response('down', { status: 503 });
    if (u.hostname === 'challenges.cloudflare.com') {
      calls.push('turnstile');
      return ok({ success: !down.has('turnstile') });
    }
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer svc');
    const object = /^\/storage\/v1\/object\/(sign\/)?resumes\/?(.*)$/.exec(u.pathname);
    if (object?.[1]) {
      calls.push('sign');
      if (down.has('sign') || !files.has(object[2] ?? '')) return no();
      const { expiresIn } = JSON.parse(String(body)) as { expiresIn: number };
      return ok({ signedURL: `/object/sign/resumes/${object[2]}?token=${expiresIn}` });
    }
    if (object && method === 'DELETE') {
      calls.push('delete file');
      if (down.has('delete')) return no();
      const { prefixes } = JSON.parse(String(body)) as { prefixes: string[] };
      prefixes.forEach((p) => files.delete(p));
      return ok([]);
    }
    if (object) {
      calls.push('upload');
      if (down.has('upload')) return no();
      expect(new Headers(init?.headers).get('Content-Type')).toBe('application/pdf');
      files.set(object[2] ?? '', body as Blob);
      return ok();
    }
    if (!u.pathname.endsWith('/career_applications')) return ok([]);
    calls.push(`${method} rows`);
    if (method === 'GET') return down.has('read') ? no() : ok(query(u));
    if (method === 'POST') {
      if (down.has('insert')) return no();
      rows.push({ notified_at: null, confirmed_at: null, notify_attempts: 0, notify_error: null });
      Object.assign(rows.at(-1) ?? {}, JSON.parse(String(body)));
      if (down.has('reply')) throw new Error('connection lost');
    }
    if (method === 'PATCH') query(u).forEach((r) => Object.assign(r, JSON.parse(String(body))));
    if (method === 'DELETE') query(u).forEach((r) => rows.splice(rows.indexOf(r), 1));
    return new Response(null, { status: 204 });
  };
  const mailer = { send: async (m: MailMessage) => (mail.push(m), state.mailResult) };
  return { rows, files, mail, calls, down, waits, fetch, mailer, state };
}
type Backend = ReturnType<typeof backend>;

const ENV: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_KEY: 'svc',
  TURNSTILE_SECRET: 'ts',
  IP_HASH_SALT: 'salt',
  NOTIFY_CAREERS_TO: 'founder@example.com',
  MAIL_RELAY_URL: 'https://relay.test/exec',
};
type Fields = Record<string, string | File | null>;
const GOOD: Fields = {
  role: 'frontend-developer',
  company_website: '',
  name: 'Asha Rao',
  email: 'Asha@Example.com',
  link: 'https://github.com/asha',
  resume: pdf(),
  message: 'I have built three accessible sites with Astro and would like to do that here.',
  consent: 'on',
  'cf-turnstile-response': 'token',
};
interface Sent {
  script?: boolean;
  headers?: Record<string, string>;
  env?: Partial<Env>;
  at?: Date;
}
/** Sends the form as the page's script does, or as a browser without JavaScript. */
async function apply(b: Backend, over: Fields = {}, o: Sent = {}) {
  const body = new FormData();
  for (const [k, v] of Object.entries({ ...GOOD, ...over })) if (v !== null) body.set(k, v);
  const req = new Request(`${SITE}/api/careers/apply`, {
    method: 'POST',
    headers: {
      Origin: SITE,
      'CF-Connecting-IP': '203.0.113.7',
      ...(o.script === false ? { Accept: 'text/html' } : { Accept: 'application/json' }),
      ...o.headers,
    },
    body,
  });
  const ctx = { waitUntil: (p: Promise<unknown>) => void b.waits.push(p) };
  const env = { ...ENV, ...o.env };
  const res = await handleApply(req, env, ctx, b.fetch, b.mailer, o.at ?? NOW, ROLES);
  await Promise.all(b.waits);
  return {
    status: res.status,
    location: res.headers.get('Location'),
    body: res.status === 303 ? null : await res.json(),
  };
}
const OK = { status: 200, location: null, body: { ok: true } };
const failed = (status: number, errors: object) => ({
  status,
  location: null,
  body: { ok: false, errors },
});

test('an application is stored, its resume goes to the private bucket, and two mails go out', async () => {
  const b = backend();
  expect(await apply(b)).toEqual(OK);
  const [row] = b.rows;
  const id = String(row?.['id']);
  expect(id).toMatch(UUID);
  expect(row).toEqual({
    id,
    created_at: NOW.toISOString(),
    delete_after: '2027-12-22T10:00:00.000Z',
    role_slug: 'frontend-developer',
    role_title: 'Frontend Developer',
    area: null,
    name: 'Asha Rao',
    email: 'asha@example.com',
    link: 'https://github.com/asha',
    resume_path: `${id}.pdf`,
    message: GOOD['message'],
    consent_at: NOW.toISOString(),
    ip_hash: row?.['ip_hash'],
    notified_at: NOW.toISOString(),
    confirmed_at: NOW.toISOString(),
    notify_attempts: 0,
    notify_error: null,
  });
  expect(row?.['ip_hash']).toMatch(/^[0-9a-f]{64}$/);
  // the person's own file name is used nowhere
  expect([...b.files.keys()]).toEqual([`${id}.pdf`]);
  expect(b.files.get(`${id}.pdf`)?.size).toBe(900);
  expect(JSON.stringify([b.rows, b.mail])).not.toContain('final CV');
  expect(b.mail).toEqual([
    {
      kind: 'notify',
      id,
      to: 'founder@example.com',
      subject: '[AERION Careers] Frontend Developer: Asha Rao',
      replyTo: 'asha@example.com',
      text: `New application

Role:      Frontend Developer
Name:      Asha Rao
Email:     asha@example.com
Link:      https://github.com/asha
Resume:    https://db.test/storage/v1/object/sign/resumes/${id}.pdf?token=604800 (expires in 7 days)
Received:  22 December 2026 at 3:30 pm IST
Reference: ${id}

Message
${GOOD['message']}`,
    },
    // another id than the notification, or the relay would drop it as a repeat
    {
      kind: 'confirm',
      id: `${id}-confirm`,
      to: 'asha@example.com',
      name: 'Asha Rao',
      role: 'Frontend Developer',
    },
  ]);
  // the answer did not wait for the mail
  expect(b.calls.slice(0, 5)).toEqual(['turnstile', 'GET rows', 'GET rows', 'upload', 'POST rows']);
});

test('an open application carries its area; a link alone is enough', async () => {
  const b = backend();
  const open = { role: 'open-application', area: 'Content', resume: null };
  expect(await apply(b, open)).toEqual(OK);
  expect(b.rows[0]).toMatchObject({
    role_slug: 'open-application',
    role_title: 'Open application',
    area: 'Content',
    resume_path: null,
  });
  const [notice, confirm] = b.mail;
  expect(notice?.kind === 'notify' && notice.text).toContain(
    'Link:      https://github.com/asha\nArea:      Content\nResume:    none\n',
  );
  expect(confirm).toMatchObject({ kind: 'confirm', role: '' });
  expect(b.calls).not.toContain('upload');
  // a role page has no area field; one that is sent anyway is not kept
  await apply(b, { area: 'Content', email: 'b@example.com' });
  expect(b.rows[1]?.['area']).toBeNull();
});

const INTERN: Fields = {
  role: 'research-intern',
  link: '',
  phone: '+91 98765-43210',
  city: ' Nagpur,  Goa ',
  college: 'City College',
  course: 'BCom',
  year: 'Second year',
  portfolio: '',
  skills: 'Spreadsheets and\r\ninterviews.',
  availability: 'From 5 January, 15 hours a week',
  unpaid: 'on',
};

test('an internship application carries the study details to the row and the mail', async () => {
  const b = backend();
  expect(await apply(b, INTERN)).toEqual(OK);
  expect(b.rows[0]).toMatchObject({
    role_title: 'Research Intern',
    link: null,
    phone: '+919876543210',
    city: 'Nagpur, Goa',
    college: 'City College',
    course: 'BCom',
    study_year: 'Second year',
    portfolio: null,
    skills: 'Spreadsheets and\ninterviews.',
    availability: 'From 5 January, 15 hours a week',
    unpaid_ack_at: NOW.toISOString(),
  });
  const notice = b.mail[0];
  const mail = notice?.kind === 'notify' ? notice.text : '';
  expect(mail).toContain(`Email:     asha@example.com
Phone:     +919876543210
City:      Nagpur, Goa
College:   City College
Course:    BCom, Second year
Available: From 5 January, 15 hours a week
Link:      none
Resume:    `);
  expect(mail).toContain('\n\nSkills and experience\nSpreadsheets and\ninterviews.');
  // the other forms do not ask for these; what is sent anyway is not kept
  await apply(b, { ...INTERN, role: 'content-lead' });
  expect(Object.keys(b.rows[1] ?? {})).not.toEqual(expect.arrayContaining(['phone']));
  expect(b.rows[1]).not.toHaveProperty('unpaid_ack_at');
});

test('an internship needs every detail, the resume and the unpaid box', async () => {
  const b = backend();
  const none = Object.fromEntries(Object.keys(INTERN).map((k) => [k, null]));
  const missing = { ...none, role: 'research-intern', resume: null };
  expect(await apply(b, missing)).toEqual(
    failed(422, {
      phone: 'phone',
      city: 'city',
      college: 'college',
      course: 'course',
      year: 'year',
      resume: 'needResume',
      skills: 'skillsShort',
      availability: 'availability',
      unpaid: 'unpaid',
    }),
  );
  expect(b.calls).toEqual([]);
  // without JavaScript: the first of them, in the order of the form
  expect((await apply(b, missing, { script: false })).location).toBe(
    '/careers/research-intern?error=phone#apply-phone',
  );
});

test('requests from elsewhere, of another kind or too large are refused unread', async () => {
  const b = backend();
  for (const Origin of ['https://evil.test', 'null', ''])
    expect((await apply(b, {}, { headers: { Origin } })).status, Origin).toBe(403);
  const wrongType = { headers: { 'Content-Type': 'application/json' } };
  expect((await apply(b, {}, wrongType)).status).toBe(415);
  const large = failed(413, { resume: 'resumeSize' });
  const declared = { headers: { 'Content-Length': String(3 * 1024 * 1024 + 1) } };
  expect(await apply(b, {}, declared)).toEqual(large);
  // without a length the body is counted as it arrives
  expect(await apply(b, { resume: pdf(3 * 1024 * 1024) })).toEqual(large);
  expect(await apply(b, { resume: pdf(RESUME_MAX + 1) })).toEqual(
    failed(422, { resume: 'resumeSize' }),
  );
  expect(b.calls).toEqual([]);
  expect(await apply(b, { resume: pdf(RESUME_MAX) })).toEqual(OK);
});

test('a filled honeypot looks like success and stores nothing', async () => {
  const b = backend();
  expect(await apply(b, { company_website: 'https://spam.test' })).toEqual(OK);
  const native = await apply(b, { company_website: 'x' }, { script: false });
  expect(native).toMatchObject({ status: 303, location: '/careers/applied' });
  expect([b.calls, b.rows, b.mail]).toEqual([[], [], []]);
});

test('the Worker checks every field itself and answers with codes', async () => {
  const b = backend();
  const cases: [Fields, object][] = [
    [{ resume: pdf(900, '\x89PNG\r\n') }, { resume: 'resumeType' }],
    [{ resume: new File(['%PDF-'], 'cv.pdf', { type: 'image/png' }) }, { resume: 'resumeType' }],
    [{ resume: new File([], 'empty.pdf', { type: 'application/pdf' }) }, { resume: 'resumeType' }],
    [{ role: 'chief-of-staff' }, { role: 'generic' }],
    [{ role: 'constructor' }, { role: 'generic' }],
    [{ role: null }, { role: 'generic' }],
    [{ role: 'open-application' }, { area: 'area' }],
    [{ role: 'open-application', area: 'Sales' }, { area: 'area' }],
    [{ resume: null, link: '' }, { link: 'needResumeOrLink' }],
    [
      { name: 'A', email: 'a@b', link: 'http://x.com', message: 'Hi', consent: null },
      { name: 'name', email: 'email', link: 'link', message: 'messageShort', consent: 'consent' },
    ],
  ];
  for (const [over, errors] of cases) expect(await apply(b, over)).toEqual(failed(422, errors));
  expect(b.calls).toEqual([]);
});

test('Turnstile is required from the page, and nothing is stored when it says no', async () => {
  const b = backend();
  const refused = failed(422, { turnstile: 'generic' });
  expect(await apply(b, { 'cf-turnstile-response': null })).toEqual(refused);
  b.down.add('turnstile');
  expect(await apply(b)).toEqual(refused);
  // a browser without JavaScript cannot have a token, but a wrong one is still wrong
  expect((await apply(b, {}, { script: false })).location).toBe(
    '/careers/frontend-developer?error=generic#apply-generic',
  );
  expect(b.rows).toEqual([]);
});

test('three applications an hour per connection; the fourth waits', async () => {
  const b = backend();
  const from = (ip: string, n: number, at = NOW) =>
    apply(b, { email: `p${n}@example.com` }, { headers: { 'CF-Connecting-IP': ip }, at });
  for (const n of [1, 2, 3]) expect(await from('203.0.113.7', n)).toEqual(OK);
  expect(await from('203.0.113.7', 4)).toEqual(failed(429, { form: 'rate' }));
  expect(await from('203.0.113.8', 4)).toEqual(OK);
  const later = new Date(NOW.getTime() + 61 * 60_000);
  expect(await from('203.0.113.7', 5, later)).toEqual(OK);
  // one home or phone on IPv6 owns a whole /64
  for (const n of [6, 7, 8]) expect(await from(`2001:db8:1:2::${n}`, n)).toEqual(OK);
  expect((await from('2001:db8:1:2:aaaa:bbbb:cccc:dddd', 9)).status).toBe(429);
  expect(await from('2001:db8:1:3::1', 9)).toEqual(OK);
  expect(JSON.stringify(b.rows)).not.toMatch(/203\.0\.113|2001:db8/);
  // the short burst limit the other forms share
  const FORM_LIMITER = { limit: async () => ({ success: false }) };
  expect(await apply(b, {}, { env: { FORM_LIMITER } })).toEqual(failed(429, { form: 'rate' }));
});

test('the same person and role within a day is a success without a second mail', async () => {
  const b = backend();
  await apply(b);
  expect(await apply(b, { email: ' ASHA@example.com ' })).toEqual(OK);
  expect([b.rows.length, b.files.size, b.mail.length]).toEqual([1, 1, 2]);
  expect(await apply(b, { role: 'operations-associate' })).toEqual(OK);
  const tomorrow = { at: new Date(NOW.getTime() + 25 * 3_600_000) };
  expect(await apply(b, {}, tomorrow)).toEqual(OK);
  expect(b.rows).toHaveLength(3);
});

test('when storage or the database fails, nothing is left behind', async () => {
  const generic = { form: 'generic' };
  const upload = backend();
  upload.down.add('upload');
  expect(await apply(upload)).toEqual(failed(502, generic));
  const insert = backend();
  insert.down.add('insert');
  expect(await apply(insert)).toEqual(failed(500, generic));
  // the limits cannot be checked, so the application is not taken
  const read = backend();
  read.down.add('read');
  expect(await apply(read)).toEqual(failed(500, generic));
  for (const b of [upload, insert, read])
    expect([b.rows, b.files.size, b.mail]).toEqual([[], 0, []]);
  // the row was stored and only the answer was lost: the application counts
  const reply = backend();
  reply.down.add('reply');
  expect(await apply(reply)).toEqual(OK);
  expect([reply.rows.length, reply.files.size, reply.mail.length]).toEqual([1, 1, 2]);
});

test('a missing secret is a server error that names the secret and nothing else', async () => {
  const log = console.error;
  for (const name of ['IP_HASH_SALT', 'TURNSTILE_SECRET'] as const) {
    const said: unknown[][] = [];
    console.error = (...a: unknown[]) => void said.push(a);
    try {
      const b = backend();
      expect(await apply(b, {}, { env: { [name]: '' } })).toEqual(failed(500, { form: 'generic' }));
      expect(b.calls).toEqual([]);
    } finally {
      console.error = log;
    }
    expect(said).toEqual([[`careers: ${name} is not set`]]);
  }
});

test('without JavaScript every answer is a page', async () => {
  const b = backend();
  const native = (over: Fields, headers = {}) =>
    apply(b, { 'cf-turnstile-response': null, ...over }, { script: false, headers });
  expect(await native({})).toEqual({ status: 303, location: '/careers/applied', body: null });
  expect(b.rows).toHaveLength(1);
  const to = async (over: Fields, headers = {}) => (await native(over, headers)).location;
  expect(await to({ resume: null, link: '' })).toBe(
    '/careers/frontend-developer?error=needResumeOrLink#apply-needResumeOrLink',
  );
  // the first problem in the order of the form
  expect(await to({ role: 'open-application', message: 'Hi' })).toBe(
    '/careers/open-application?error=area#apply-area',
  );
  // a body that is too large is not read, so the page is the one it came from, if that is ours
  const size = { 'Content-Length': '9999999' };
  const error = '?error=resumeSize#apply-resumeSize';
  expect(await to({}, { ...size, Referer: `${SITE}/careers/content-lead?x=1` })).toBe(
    `/careers/content-lead${error}`,
  );
  for (const Referer of ['https://evil.test/careers/x', `${SITE}//evil.test`, `${SITE}/work`, ''])
    expect(await to({}, { ...size, Referer }), Referer).toBe(`/careers${error}`);
  // a role that was taken down while its page was open
  expect(await to({ role: 'gone' }, { Referer: `${SITE}/careers/gone` })).toBe(
    '/careers/gone?error=generic#apply-generic',
  );
});

test('a mail failure never reaches the person; the row keeps the reason', async () => {
  const b = backend({ ok: false, reason: 'quota' });
  expect(await apply(b)).toEqual(OK);
  expect(b.rows[0]).toMatchObject({
    notified_at: null,
    confirmed_at: null,
    notify_attempts: 1,
    notify_error: 'quota',
  });
  // the relay is not set up yet: no attempt is spent
  const early = backend({ ok: false, reason: 'not_configured' });
  await apply(early, {}, { env: { NOTIFY_CAREERS_TO: '' } });
  expect(early.rows[0]).toMatchObject({ notify_attempts: 0, notify_error: 'not_configured' });
});

test('the retry sends what is missing and gives up after five tries', async () => {
  const b = backend({ ok: false, reason: 'network' });
  const run = (minutes: number) =>
    retryNotices(b.fetch, ENV, b.mailer, new Date(NOW.getTime() + minutes * 60_000));
  await apply(b);
  // the founders' mail goes out, the confirmation still fails
  b.mail.length = 0;
  const send = b.mailer.send;
  b.mailer.send = async (m) => (
    await send(m),
    m.kind === 'notify' ? { ok: true } : b.state.mailResult
  );
  expect(await run(15)).toBe(1);
  expect(b.mail.map((m) => m.kind)).toEqual(['notify', 'confirm']);
  expect(b.rows[0]).toMatchObject({ confirmed_at: null, notify_attempts: 2 });
  // from now on only the confirmation is sent, five tries in all
  b.mail.length = 0;
  for (const m of [30, 45, 60, 75, 90]) await run(m);
  expect(b.mail.map((m) => m.kind)).toEqual(['confirm', 'confirm', 'confirm']);
  expect(b.rows[0]).toMatchObject({ notify_attempts: 5, notify_error: 'network' });
  // a row older than two days is left alone
  Object.assign(b.rows[0] ?? {}, { notify_attempts: 0 });
  expect(await run(2 * 24 * 60 + 1)).toBe(0);
  b.state.mailResult = { ok: true };
  expect(await run(100)).toBe(1);
  expect(b.rows[0]).toMatchObject({ notify_error: null });
});

test('a resume link that cannot be made is tried again; the last mail goes without it', async () => {
  const b = backend();
  b.down.add('sign');
  await apply(b);
  // the confirmation does not wait for the link
  expect(b.mail.map((m) => m.kind)).toEqual(['confirm']);
  expect(b.rows[0]).toMatchObject({ notified_at: null, notify_attempts: 1, notify_error: 'error' });
  for (const m of [15, 30, 45])
    await retryNotices(b.fetch, ENV, b.mailer, new Date(+NOW + m * 6e4));
  expect(b.mail).toHaveLength(1);
  await retryNotices(b.fetch, ENV, b.mailer, new Date(+NOW + 36e5));
  const last = b.mail[1];
  expect(last?.kind === 'notify' && last.text).toContain(
    `Resume:    ${b.rows[0]?.['resume_path']} in the private resumes bucket (the link could not be made)`,
  );
  expect(b.rows[0]?.['notified_at']).not.toBeNull();
});

test('after twelve months the resume goes first, then the row', async () => {
  const b = backend();
  await apply(b);
  await apply(b, { email: 'b@example.com', resume: null });
  await apply(b, { email: 'c@example.com' }, { at: new Date('2027-01-10T00:00:00Z') });
  expect(await purgeApplications(b.fetch, ENV, new Date('2027-12-22T03:00:00Z'))).toBe(0);
  expect(b.rows).toHaveLength(3);
  // the file could not be deleted: the row stays, because it is the only record of the file
  const later = new Date('2027-12-23T03:00:00Z');
  const log = console.error;
  console.error = () => {};
  b.down.add('delete');
  expect(await purgeApplications(b.fetch, ENV, later)).toBe(0);
  console.error = log;
  expect([b.rows.length, b.files.size]).toEqual([3, 2]);
  b.down.delete('delete');
  b.calls.length = 0;
  expect(await purgeApplications(b.fetch, ENV, later)).toBe(2);
  expect(b.calls).toEqual(['GET rows', 'delete file', 'DELETE rows']);
  expect(b.rows.map((r) => r['email'])).toEqual(['c@example.com']);
  expect([...b.files.keys()]).toEqual([b.rows[0]?.['resume_path']]);
});

test('the Worker routes the form to its endpoint', async () => {
  const ctx = { waitUntil: () => {} };
  const send = (init: RequestInit) =>
    worker.fetch(new Request(`${SITE}/api/careers/apply`, init), ENV, ctx);
  expect((await send({ method: 'GET' })).status).toBe(405);
  expect((await send({ method: 'POST', body: '{}' })).status).toBe(415);
});

test('the database and the bucket enforce the same limits as the form', () => {
  const sql = readFileSync('supabase/migrations/20261222120000_career_applications.sql', 'utf8');
  for (const rule of [
    `char_length(name) between ${NAME.min} and ${NAME.max}`,
    `char_length(message) between ${MESSAGE.min} and ${MESSAGE.max}`,
    `char_length(link) <= ${LINK_MAX}`,
    `'resumes', false, ${RESUME_MAX}, array['application/pdf']`,
    'enable row level security',
  ])
    expect(sql).toContain(rule);
  const intern = readFileSync('supabase/migrations/20261223090000_intern_applications.sql', 'utf8');
  const between = (c: string, l: { min: number; max: number }) =>
    `char_length(${c}) between ${l.min} and ${l.max}`;
  for (const rule of [
    between('city', SHORT),
    between('college', SHORT),
    between('course', SHORT),
    between('skills', SKILLS),
    between('availability', AVAILABILITY),
    `char_length(portfolio) <= ${LINK_MAX}`,
  ])
    expect(intern).toContain(rule);
  expect(sql).not.toMatch(/create policy/i);
});
