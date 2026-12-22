/**
 * Release 2 §5.3: the founders' notification for a saved form row, sent through the mail relay
 * and recorded on the row. The wording and layout are the ones the contact and audit emails had
 * before the relay: a subject line and the submitted fields as indented JSON. A retry rebuilds
 * the same text from the stored row.
 */
import type { Env, Fetch } from './env';
import type { Mailer, NotifyMessage } from './mail/types';
import { update } from './services';

/** Release 2 §3.5: how often a mail is tried before the retry job leaves its row alone */
export const MAX_ATTEMPTS = 5;

export type Row = Record<string, unknown> & { id: string; notify_attempts?: number };

interface Notice {
  /** the submitted fields, in the order the email lists them */
  fields: readonly string[];
  subject: (row: Row) => string;
}

export const NOTICES = {
  audit_requests: {
    fields: ['biz', 'type', 'city', 'maps', 'email', 'consent', 'interest', 'source_page', 'utm'],
    subject: (r) =>
      `Audit request: ${String(r['biz'])} (${String(r['type'])}, ${String(r['city'])})`,
  },
  contact_messages: {
    fields: ['name', 'email', 'message', 'topic', 'consent', 'source_page', 'utm'],
    subject: (r) => `Message from ${String(r['name'])}`,
  },
} satisfies Record<string, Notice>;

export type NoticeTable = keyof typeof NOTICES;

export const notice = (table: NoticeTable, row: Row, to: string): NotifyMessage => {
  const n: Notice = NOTICES[table];
  const fields = Object.fromEntries(n.fields.map((f) => [f, row[f] ?? null]));
  const email = row['email'];
  return {
    kind: 'notify',
    id: row.id,
    to,
    subject: n.subject(row),
    text: JSON.stringify(fields, null, 2),
    ...(typeof email === 'string' && email ? { replyTo: email } : {}),
  };
};

/**
 * Sends the notification for one row and writes the outcome to it. A failure never throws: it
 * adds an attempt and stores the reason. "not_configured" stores the reason without spending an
 * attempt, so the retry job sends once the relay is set up.
 */
export async function deliver(
  fetch: Fetch,
  env: Env,
  mailer: Mailer,
  table: NoticeTable,
  row: Row,
  now: Date,
): Promise<boolean> {
  const to = env.NOTIFY_CONTACT_TO;
  const result = to
    ? await mailer.send(notice(table, row, to))
    : ({ ok: false, reason: 'not_configured' } as const);
  const patch = result.ok
    ? { notified_at: now.toISOString(), notify_error: null }
    : result.reason === 'not_configured'
      ? { notify_error: result.reason }
      : { notify_attempts: (row.notify_attempts ?? 0) + 1, notify_error: result.reason };
  await update(fetch, env, table, row.id, patch);
  return result.ok;
}
