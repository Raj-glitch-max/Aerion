import { test, expect } from '@playwright/test';
import type { Env, Fetch } from '../../worker/src/env';
import type { MailMessage, MailResult, Mailer } from '../../worker/src/mail/types';
import { deliver, notice, type Row } from '../../worker/src/notify';
import { validateAudit, validateContact } from '../../worker/src/validate';

// Release 2 §3.5, §5.3: the founders' notifications, and how their result is recorded.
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
