/**
 * Release 2 §3.5 retry job, every 15 minutes: saved form rows whose notification has not gone
 * out, with attempts left and under two days old, are sent again. The relay ignores a repeated id
 * for six hours, so a row that did go out is never sent twice.
 */
import type { Env, Fetch } from './env';
import type { Mailer } from './mail/types';
import { NOTICES, deliver, type NoticeTable, type Row } from './notify';
import { select } from './services';

export const MAX_ATTEMPTS = 5;
const WINDOW = 2 * 86_400_000;
/** rows per table and run: a send takes three subrequests, and the free plan allows 50 */
const BATCH = 5;

/** Returns how many notifications went out. Without a relay URL it does nothing at all. */
export async function retryNotices(
  fetch: Fetch,
  env: Env,
  mailer: Mailer,
  now: Date,
): Promise<number> {
  if (!env.MAIL_RELAY_URL) return 0;
  const since = encodeURIComponent(new Date(now.getTime() - WINDOW).toISOString());
  let sent = 0;
  for (const table of Object.keys(NOTICES) as NoticeTable[]) {
    const pending = `notified_at=is.null&notify_attempts=lt.${MAX_ATTEMPTS}&created_at=gt.${since}`;
    const rows = await select<Row>(
      fetch,
      env,
      `${table}?${pending}&order=created_at.asc&limit=${BATCH}`,
    );
    for (const row of rows) if (await deliver(fetch, env, mailer, table, row, now)) sent += 1;
  }
  return sent;
}
