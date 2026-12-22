import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import worker, { CRON_PURGE, CRON_RETRY } from '../../worker/src/index';
import type { Env, Fetch } from '../../worker/src/env';
import type { MailMessage, MailResult, Mailer } from '../../worker/src/mail/types';
import { MAX_ATTEMPTS, deliver, notice, type Row } from '../../worker/src/notify';
import { retryNotices } from '../../worker/src/retry';
import { validateAudit, validateContact } from '../../worker/src/validate';

// Release 2 §3.5, §5.3: the founders' notifications, how their result is recorded, and the retry.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'pure logic: run once');
});

const NOW = new Date('2026-12-22T10:00:00Z');
const ID = '3f0c1a52-7f0e-4a63-9d1e-0c5a4b7f2a11';
const ENV: Env = {
  SUPABASE_URL: 'https://db.example',
  SUPABASE_SERVICE_KEY: 'svc',
  MAIL_RELAY_URL: 'https://relay.example/exec',
  MAIL_RELAY_SECRET: 'shh',
  NOTIFY_CONTACT_TO: 'founder@example.com',
};
const contact = validateContact({
  name: 'Asha Rao',
  email: 'Asha@Example.com',
  message: 'Hello there',
  topic: 'website',
  consent: 'on',
  source_page: '/contact',
});
const audit = validateAudit({
  biz: 'Smile Dental',
  type: 'Clinic',
  city: 'Nashik',
  email: 'owner@example.com',
  consent: 'on',
  source_page: '/',
});
if (!contact.ok || !audit.ok) throw new Error('the sample forms must be valid');
/** a stored row: the cleaned fields plus the columns the database adds */
const stored = (fields: object, over: object = {}): Row => ({
  id: ID,
  created_at: '2026-12-22T09:00:00Z',
  status: 'new',
  delete_after: '2027-12-22T09:00:00Z',
  notified_at: null,
  notify_attempts: 0,
  notify_error: null,
  ...fields,
  ...over,
});

function db(rows: Record<string, Row[]> = {}) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const fetch: Fetch = async (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (method !== 'GET') return new Response(null, { status: 204 });
    return Response.json(rows[/v1\/(\w+)\?/.exec(url)?.[1] ?? ''] ?? []);
  };
  return { calls, fetch };
}
function outbox(result: MailResult = { ok: true }) {
  const sent: MailMessage[] = [];
  const mailer: Mailer = { send: async (m) => (sent.push(m), result) };
  return { sent, mailer };
}

test('a notice keeps the subject and layout the emails had, and replies go to the visitor', () => {
  expect(notice('contact_messages', stored(contact.row), 'founder@example.com')).toEqual({
    kind: 'notify',
    id: ID,
    to: 'founder@example.com',
    subject: 'Message from Asha Rao',
    text: JSON.stringify(contact.row, null, 2),
    replyTo: 'asha@example.com',
  });
  expect(notice('audit_requests', stored(audit.row), 'founder@example.com')).toMatchObject({
    subject: 'Audit request: Smile Dental (Clinic, Nashik)',
    text: JSON.stringify(audit.row, null, 2),
    replyTo: 'owner@example.com',
  });
});

test('the result is written to the row: sent, failed, or not set up yet', async () => {
  const row = stored(contact.row, { notify_attempts: 1 });
  const cases: [MailResult, Env, object][] = [
    [{ ok: true }, ENV, { notified_at: NOW.toISOString(), notify_error: null }],
    [{ ok: false, reason: 'quota' }, ENV, { notify_attempts: 2, notify_error: 'quota' }],
    // nothing was tried, so no attempt is spent and the retry sends once the relay is set up
    [{ ok: false, reason: 'not_configured' }, ENV, { notify_error: 'not_configured' }],
    [{ ok: true }, { ...ENV, NOTIFY_CONTACT_TO: '' }, { notify_error: 'not_configured' }],
  ];
  for (const [result, env, patch] of cases) {
    const d = db();
    await deliver(d.fetch, env, outbox(result).mailer, 'contact_messages', row, NOW);
    expect(d.calls).toEqual([
      {
        method: 'PATCH',
        url: `https://db.example/rest/v1/contact_messages?id=eq.${ID}`,
        body: patch,
      },
    ]);
  }
});

test('the retry sends only recent rows with attempts left, from every form', async () => {
  const d = db({
    audit_requests: [stored(audit.row)],
    contact_messages: [stored(contact.row, { notify_attempts: 4 })],
  });
  const o = outbox();
  expect(await retryNotices(d.fetch, ENV, o.mailer, NOW)).toBe(2);
  const reads = d.calls.filter((c) => c.method === 'GET').map((c) => new URL(c.url));
  expect(reads.map((u) => u.pathname)).toEqual([
    '/rest/v1/audit_requests',
    '/rest/v1/contact_messages',
    '/rest/v1/career_applications',
  ]);
  for (const u of reads) {
    // an application also waits for its confirmation
    if (u.pathname.endsWith('career_applications'))
      expect(u.searchParams.get('or')).toBe('(notified_at.is.null,confirmed_at.is.null)');
    else expect(u.searchParams.get('notified_at')).toBe('is.null');
    expect(u.searchParams.get('notify_attempts')).toBe(`lt.${MAX_ATTEMPTS}`);
    expect(u.searchParams.get('created_at')).toBe('gt.2026-12-20T10:00:00.000Z');
  }
  expect(o.sent.map((m) => m.id)).toEqual([ID, ID]);
  expect(d.calls.filter((c) => c.method === 'PATCH')).toHaveLength(2);
});

test('without a relay URL the retry touches nothing', async () => {
  const d = db({ contact_messages: [stored(contact.row)] });
  const o = outbox();
  expect(await retryNotices(d.fetch, { ...ENV, MAIL_RELAY_URL: '' }, o.mailer, NOW)).toBe(0);
  expect(d.calls).toEqual([]);
  expect(o.sent).toEqual([]);
});

test('the two crons in wrangler.jsonc are the two jobs the Worker runs', async () => {
  const config = readFileSync('worker/wrangler.jsonc', 'utf8');
  const crons = /"crons":\s*(\[[^\]]*\])/.exec(config)?.[1] ?? '[]';
  expect(JSON.parse(crons)).toEqual([CRON_RETRY, CRON_PURGE]);
  const real = globalThis.fetch;
  const methods: Record<string, string[]> = {};
  try {
    for (const cron of [CRON_RETRY, CRON_PURGE]) {
      const seen: string[] = (methods[cron] = []);
      globalThis.fetch = (async (_url: string, init?: RequestInit) => {
        seen.push(init?.method ?? 'GET');
        return Response.json([]);
      }) as typeof globalThis.fetch;
      const waits: Promise<unknown>[] = [];
      await worker.scheduled({ cron }, ENV, { waitUntil: (p) => void waits.push(p) });
      await Promise.all(waits);
    }
  } finally {
    globalThis.fetch = real;
  }
  // one read per form; the purge deletes three tables and first reads which applications expired
  expect(methods[CRON_RETRY]).toEqual(['GET', 'GET', 'GET']);
  expect(methods[CRON_PURGE]).toEqual(['DELETE', 'DELETE', 'DELETE', 'GET']);
});
