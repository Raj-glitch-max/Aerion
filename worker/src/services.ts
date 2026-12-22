/**
 * §17 outside calls: Turnstile siteverify and Supabase over PostgREST (service key, no client
 * library). Each takes the injected `fetch`. Mail goes through mail/relay.ts.
 */
import type { Env, Fetch } from './env';

const TIMEOUT = 1200; // keep the whole response under §17.1's 1.5s
export const BACKGROUND = 10_000; // work after the reply and in the crons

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
  limit = TIMEOUT,
): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return false;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: headers(env),
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(limit),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Reads rows with a PostgREST query (`table?column=eq.value&…`); null when that failed. */
export async function rows<T>(fetch: Fetch, env: Env, query: string): Promise<T[] | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return null;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, {
      headers: headers(env),
      signal: AbortSignal.timeout(BACKGROUND),
    });
    return res.ok ? ((await res.json()) as T[]) : null;
  } catch {
    return null;
  }
}
/** The same for the crons, where a failed read is an empty one: the next run reads again. */
export const select = async <T>(fetch: Fetch, env: Env, query: string): Promise<T[]> =>
  (await rows<T>(fetch, env, query)) ?? [];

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

/** Deletes the rows a PostgREST query matches. */
export async function erase(fetch: Fetch, env: Env, query: string): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return false;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, {
      method: 'DELETE',
      headers: headers(env),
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
