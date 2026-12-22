/**
 * Release 2 §3.5, §3.6: the private `resumes` bucket (Supabase Storage, service key only). An
 * object is named after its application, `<uuid>.pdf`; a person's own file name is never used.
 */
import type { Env, Fetch } from './env';

const BUCKET = 'resumes';
const TIMEOUT = 10_000;
/** 7 days: how long the link in the founders' mail opens the resume */
export const LINK_SECONDS = 604_800;

const call = (
  fetch: Fetch,
  env: Env,
  method: string,
  path: string,
  body: BodyInit,
  type = 'application/json',
) =>
  fetch(`${env.SUPABASE_URL ?? ''}/storage/v1/object/${path}`, {
    method,
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY ?? '',
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY ?? ''}`,
      'Content-Type': type,
    },
    body,
    signal: AbortSignal.timeout(TIMEOUT),
  });

export async function upload(fetch: Fetch, env: Env, path: string, pdf: Blob): Promise<boolean> {
  try {
    return (await call(fetch, env, 'POST', `${BUCKET}/${path}`, pdf, 'application/pdf')).ok;
  } catch {
    return false;
  }
}

/** Deletes objects. One that is already gone counts as deleted. */
export async function remove(fetch: Fetch, env: Env, paths: string[]): Promise<boolean> {
  if (!paths.length) return true;
  try {
    return (await call(fetch, env, 'DELETE', BUCKET, JSON.stringify({ prefixes: paths }))).ok;
  } catch {
    return false;
  }
}

/** A link that opens the resume for seven days, or null when it could not be made. */
export async function signedUrl(fetch: Fetch, env: Env, path: string): Promise<string | null> {
  try {
    const body = JSON.stringify({ expiresIn: LINK_SECONDS });
    const res = await call(fetch, env, 'POST', `sign/${BUCKET}/${path}`, body);
    if (!res.ok) return null;
    const { signedURL } = (await res.json()) as { signedURL?: string };
    // the API answers with a path under /storage/v1
    return signedURL ? `${env.SUPABASE_URL ?? ''}/storage/v1${signedURL}` : null;
  } catch {
    return null;
  }
}
