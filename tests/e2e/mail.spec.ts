import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test, expect } from '@playwright/test';
import type { Env, Fetch } from '../../worker/src/env';
import { relayMailer } from '../../worker/src/mail/relay';
import type { MailMessage } from '../../worker/src/mail/types';
import { EMAIL_RE } from '../../src/lib/email-rule';

// Release 2 §5.3: the Worker's mail client, checked with an injected fetch and against the real
// relay script (ops/mail-relay/Code.gs) running on stand-ins for the Apps Script services.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'pure logic: run once');
});

const ID = '3f0c1a52-7f0e-4a63-9d1e-0c5a4b7f2a11';
const RELAY = { MAIL_RELAY_URL: 'https://relay.example/exec', MAIL_RELAY_SECRET: 'shh' };
const NOTIFY: MailMessage = {
  kind: 'notify',
  id: ID,
  to: 'founder@example.com',
  subject: 'Message from Asha',
  text: 'Hello',
  replyTo: 'asha@example.com',
};
const CONFIRM: MailMessage = {
  kind: 'confirm',
  id: `${ID}-confirm`,
  to: 'asha@example.com',
  name: 'Asha Rao',
  role: 'Growth Intern',
};
const answer =
  (res: () => Response | Promise<Response>): Fetch =>
  async () =>
    res();

test('relay client: a plain-text JSON post with the secret in the body, redirects followed', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: Fetch = async (url, init) => {
    calls.push({ url, init: init ?? {} });
    return Response.json({ ok: true });
  };
  const mailer = relayMailer(fetch, RELAY);
  expect(await mailer.send(NOTIFY)).toEqual({ ok: true });
  expect(await mailer.send(CONFIRM)).toEqual({ ok: true });
  expect(await mailer.send({ ...CONFIRM, role: '' })).toEqual({ ok: true });
  for (const c of calls) {
    expect(c.url).toBe(RELAY.MAIL_RELAY_URL);
    expect(c.init).toMatchObject({
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    });
    expect(c.init.signal).toBeInstanceOf(AbortSignal);
  }
  const bodies = calls.map((c) => JSON.parse(String(c.init.body)));
  expect(bodies[0]).toEqual({ secret: 'shh', ...NOTIFY });
  expect(bodies[1]).toEqual({
    secret: 'shh',
    kind: 'confirm',
    id: CONFIRM.id,
    to: 'asha@example.com',
    firstName: 'Asha',
    roleTitle: 'Growth Intern',
    open: false,
  });
  expect(bodies[2]).toMatchObject({ roleTitle: '', open: true });
});

test('relay client: every failure becomes a reason code and nothing is logged', async () => {
  const logged: unknown[] = [];
  const keep = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...a: unknown[]) => void logged.push(a);
  try {
    const cases: [Fetch, string][] = [
      ...['auth', 'invalid', 'recipient', 'quota', 'error'].map((reason): [Fetch, string] => [
        answer(() => Response.json({ ok: false, reason })),
        reason,
      ]),
      [answer(() => Response.json({ ok: false, reason: 'surprise' })), 'error'],
      [answer(() => new Response('no', { status: 500 })), 'error'],
      // Google's sign-in page: a wrong URL, or a deployment that is not open to anyone
      [answer(() => new Response('<!doctype html><title>Sign in</title>')), 'error'],
      [answer(() => Promise.reject(new Error('timeout'))), 'network'],
    ];
    for (const [fetch, reason] of cases)
      expect(await relayMailer(fetch, RELAY).send(NOTIFY)).toEqual({ ok: false, reason });
    const never: Fetch = () => Promise.reject(new Error('must not be called'));
    for (const env of [{}, { ...RELAY, MAIL_RELAY_URL: '' }, { ...RELAY, MAIL_RELAY_SECRET: '' }])
      expect(await relayMailer(never, env).send(NOTIFY)).toEqual({
        ok: false,
        reason: 'not_configured',
      });
  } finally {
    Object.assign(console, keep);
  }
  expect(logged).toEqual([]);
});

/** Code.gs on stand-ins for the Google services it uses; `sent` collects its emails */
function relayScript(props: Record<string, string>, quota = 100) {
  const sent: Record<string, string>[] = [];
  const cache = new Map<string, string>();
  const store = new Map(Object.entries(props));
  const context = vm.createContext({
    console,
    MailApp: {
      getRemainingDailyQuota: () => quota,
      sendEmail: (m: Record<string, string>) => void sent.push(m),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cache.get(k) ?? null,
        put: (k: string, v: string) => void cache.set(k, v),
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => store.get(k) ?? null,
        setProperty: (k: string, v: string) => void store.set(k, v),
      }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (t: string) => ({ setMimeType: () => t }),
    },
    Utilities: { formatDate: () => '2026-12-22' },
    Session: { getScriptTimeZone: () => 'Asia/Kolkata' },
  });
  vm.runInContext(readFileSync('ops/mail-relay/Code.gs', 'utf8'), context);
  const doPost = context['doPost'] as (e: { postData: { contents: string } }) => string;
  const fetch: Fetch = async (_url, init) =>
    new Response(doPost({ postData: { contents: String(init?.body) } }));
  return { sent, fetch, rule: String(context['EMAIL_RE']) };
}

test("the forms accept an address only if the relay does: one rule, the relay's", () => {
  expect(String(EMAIL_RE)).toBe(relayScript({}).rule);
});

test('the relay script accepts what the Worker posts, and sends each id once', async () => {
  const relay = relayScript({ RELAY_SECRET: 'shh', ALLOWED_TO: 'founder@example.com' });
  const mailer = relayMailer(relay.fetch, RELAY);
  expect(await mailer.send(NOTIFY)).toEqual({ ok: true });
  expect(await mailer.send(NOTIFY)).toEqual({ ok: true });
  expect(await mailer.send(CONFIRM)).toEqual({ ok: true });
  expect(relay.sent).toHaveLength(2);
  expect(relay.sent[0]).toMatchObject({
    to: 'founder@example.com',
    subject: 'Message from Asha',
    body: 'Hello',
    replyTo: 'asha@example.com',
  });
  expect(relay.sent[1]).toMatchObject({ to: 'asha@example.com' });
  expect(relay.sent[1]?.['body']).toMatch(/^Hi Asha,[\s\S]*the Growth Intern role/);
});

test('the relay script refuses a wrong secret, an unlisted inbox and a spent quota', async () => {
  const props = { RELAY_SECRET: 'shh', ALLOWED_TO: 'founder@example.com' };
  const ask = (env: Partial<Env>, message: MailMessage, quota?: number) =>
    relayMailer(relayScript(props, quota).fetch, { ...RELAY, ...env }).send(message);
  expect(await ask({ MAIL_RELAY_SECRET: 'wrong' }, NOTIFY)).toEqual({ ok: false, reason: 'auth' });
  expect(await ask({}, { ...NOTIFY, to: 'other@example.com' })).toEqual({
    ok: false,
    reason: 'recipient',
  });
  expect(await ask({}, { ...NOTIFY, id: 'short' })).toEqual({ ok: false, reason: 'invalid' });
  expect(await ask({}, NOTIFY, 2)).toEqual({ ok: false, reason: 'quota' });
});
