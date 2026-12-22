/**
 * §17 outside calls: Turnstile siteverify, Supabase over PostgREST (service key, no client
 * library), and the founders' email through Resend. Each takes the injected `fetch`.
 */
import type { Env, Fetch } from './env';

const TIMEOUT = 1200; // keep the whole response under §17.1's 1.5s
const BACKGROUND = 10_000; // work after the reply and in the crons

export async function verifyTurnstile(
  fetch: Fetch,
  secret: string,
  token: string,
  ip: string,
): Promise<boolean> {
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

const headers = (env: Env) => ({
  apikey: env.SUPABASE_SERVICE_KEY ?? '',
  Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY ?? ''}`,
  'Content-Type': 'application/json',
  Prefer: 'return=minimal',
});

export async function insert(
  fetch: Fetch,
  env: Env,
  table: string,
  row: Record<string, unknown>,
): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return false;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: headers(env),
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Reads rows with a PostgREST query (`table?column=eq.value&…`); nothing on any failure. */
export async function select<T>(fetch: Fetch, env: Env, query: string): Promise<T[]> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return [];
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, {
      headers: headers(env),
      signal: AbortSignal.timeout(BACKGROUND),
    });
    return res.ok ? ((await res.json()) as T[]) : [];
  } catch {
    return [];
  }
}

/** Changes one row by id. Used after the reply, so it can wait longer than an insert. */
export async function update(
  fetch: Fetch,
  env: Env,
  table: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return false;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
      method: 'PATCH',
      headers: headers(env),
      body: JSON.stringify(patch),
      signal: AbortSignal.timeout(BACKGROUND),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** §17.1 cron: delete rows past `delete_after` (and events past their window). */
export async function purge(fetch: Fetch, env: Env, now: Date): Promise<number[]> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return [];
  const iso = encodeURIComponent(now.toISOString());
  const targets = [
    `audit_requests?delete_after=lt.${iso}`,
    `contact_messages?delete_after=lt.${iso}`,
    `events?delete_after=lt.${iso}`,
  ];
  return Promise.all(
    targets.map(async (t) => {
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${t}`, {
        method: 'DELETE',
        headers: headers(env),
      });
      return res.status;
    }),
  );
}

/** The founders' notification. Best effort: it runs in waitUntil and never blocks the reply. */
export async function notify(fetch: Fetch, env: Env, subject: string, text: string): Promise<void> {
  if (!env.RESEND_API_KEY || !env.NOTIFY_TO || !env.NOTIFY_FROM) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: env.NOTIFY_FROM, to: [env.NOTIFY_TO], subject, text }),
    });
  } catch {
    // a failed email must not fail the request; the row is already stored
  }
}
