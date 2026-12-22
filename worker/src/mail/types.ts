/**
 * Release 2 §5.3: how the Worker sends mail. One implementation exists (relay.ts, the Apps Script
 * relay in ops/mail-relay); the forms only see this interface.
 */

/** why a send failed; stored in the row's `notify_error` */
export type MailReason =
  'auth' | 'invalid' | 'recipient' | 'quota' | 'error' | 'not_configured' | 'network';

export type MailResult = { ok: true } | { ok: false; reason: MailReason };

/**
 * A notification to a founder inbox. `id` is the form row's uuid: the relay ignores a repeated id
 * for six hours, so a retry cannot send twice.
 */
export interface NotifyMessage {
  kind: 'notify';
  id: string;
  to: string;
  subject: string;
  text: string;
  /** the visitor's address, so a reply goes straight to them */
  replyTo?: string;
}

/**
 * The applicant's confirmation. The relay holds its wording; the Worker sends only who it is for.
 * `role` is the role title, empty for an open application. `id` must differ from the
 * notification's id for the same row, or the relay drops it as a repeat.
 */
export interface ConfirmMessage {
  kind: 'confirm';
  id: string;
  to: string;
  name: string;
  role: string;
}

export type MailMessage = NotifyMessage | ConfirmMessage;

export interface Mailer {
  send(message: MailMessage): Promise<MailResult>;
}
