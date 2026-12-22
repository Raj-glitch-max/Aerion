/**
 * §17 Worker bindings and secrets. Secrets are set with `wrangler secret put` at deploy (Phase 14,
 * needs the founders' accounts); nothing here is committed. Binding types are written out
 * locally so the Worker typechecks inside the site's DOM-lib tsconfig.
 */
export interface RateLimit {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}
export interface AssetsFetcher {
  fetch(req: Request): Promise<Response>;
}
export interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

export interface Env {
  /** Workers static assets (dist/client) */
  ASSETS?: AssetsFetcher;
  /** Workers rate-limiting binding (§17.1) */
  FORM_LIMITER?: RateLimit;
  SUPABASE_URL?: string;
  /** service-role key; RLS has no anon policies, only the Worker writes (§17.1) */
  SUPABASE_SERVICE_KEY?: string;
  TURNSTILE_SECRET?: string;
  /** days to keep form rows before the cron deletes them; default 365 (12 months, FA §3 item 9) */
  RETENTION_DAYS?: string;
  /** the mail relay's web app URL and shared secret (ops/mail-relay, Release 2 §5.3) */
  MAIL_RELAY_URL?: string;
  MAIL_RELAY_SECRET?: string;
  /** where contact messages and audit requests are sent; must be on the relay's ALLOWED_TO */
  NOTIFY_CONTACT_TO?: string;
  /** where job applications are sent; must be on the relay's ALLOWED_TO */
  NOTIFY_CAREERS_TO?: string;
  /** mixed into the hash that counts applications per connection (Release 2 §3.5 step 6) */
  IP_HASH_SALT?: string;
}

/** External calls go through this so tests can replace them. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
