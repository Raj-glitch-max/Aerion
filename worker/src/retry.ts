/**
 * Release 2 §3.5 retry job, every 15 minutes: saved form rows whose mail has not gone out, with
 * attempts left and under two days old, are sent again. The relay ignores a repeated id for six
 * hours, so a mail that did go out is never sent twice.
 */
import { TABLE, deliverApplication, type ApplicationRow } from './careers';
import type { Env, Fetch } from './env';
import type { Mailer } from './mail/types';
import { MAX_ATTEMPTS, NOTICES, deliver, type NoticeTable, type Row } from './notify';
import { select } from './services';

const WINDOW = 2 * 86_400_000;
/**
 * Rows per table and run. The free plan allows 50 subrequests: a notice takes three (the relay
 * answers through a redirect), an application six, with its resume link and two mails.
 */
const BATCH = 5;
const APPLICATIONS = 2;

/** Returns how many mails went out. Without a relay URL it does nothing at all. */
export async function retryNotices(
  fetch: Fetch,
  env: Env,
  mailer: Mailer,
  now: Date,
): Promise<number> {
  if (!env.MAIL_RELAY_URL) return 0;
  const since = encodeURIComponent(new Date(now.getTime() - WINDOW).toISOString());
  const due = `notify_attempts=lt.${MAX_ATTEMPTS}&created_at=gt.${since}&order=created_at.asc`;
  let sent = 0;
  for (const table of Object.keys(NOTICES) as NoticeTable[]) {
    const query = `${table}?notified_at=is.null&${due}&limit=${BATCH}`;
    for (const row of await select<Row>(fetch, env, query))
      if (await deliver(fetch, env, mailer, table, row, now)) sent += 1;
  }
  const missing = 'or=(notified_at.is.null,confirmed_at.is.null)';
  const query = `${TABLE}?${missing}&${due}&limit=${APPLICATIONS}`;
  for (const row of await select<ApplicationRow>(fetch, env, query))
    sent += await deliverApplication(fetch, env, mailer, row, now);
  return sent;
}
