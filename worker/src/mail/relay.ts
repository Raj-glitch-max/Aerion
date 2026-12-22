/**
 * Release 2 §5.3: the one Mailer. It posts JSON to the Apps Script web app in
 * ops/mail-relay/Code.gs, which sends from the careers Gmail account. Apps Script answers a POST
 * through a redirect, so the redirect is followed. Nothing here logs the secret, the URL or a
 * message body.
 */
import type { Env, Fetch } from '../env';
import type { MailMessage, MailReason, Mailer } from './types';

const TIMEOUT = 10_000;
/** the reasons the relay itself answers with */
const RELAY_REASONS: readonly MailReason[] = ['auth', 'invalid', 'recipient', 'quota', 'error'];

/** the fields Code.gs reads for each kind */
const payload = (m: MailMessage) =>
  m.kind === 'notify'
    ? {
        kind: m.kind,
        id: m.id,
        to: m.to,
        subject: m.subject,
        text: m.text,
        ...(m.replyTo ? { replyTo: m.replyTo } : {}),
      }
    : {
        kind: m.kind,
        id: m.id,
        to: m.to,
        firstName: m.name.trim().split(/\s+/)[0] ?? '',
        roleTitle: m.role,
        open: m.role === '',
      };

export const relayMailer = (
  fetch: Fetch,
  env: Pick<Env, 'MAIL_RELAY_URL' | 'MAIL_RELAY_SECRET'>,
): Mailer => ({
  async send(message) {
    const url = env.MAIL_RELAY_URL;
    const secret = env.MAIL_RELAY_SECRET;
    if (!url || !secret) return { ok: false, reason: 'not_configured' };
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        // a simple request: Apps Script reads the raw body and needs no preflight
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ secret, ...payload(message) }),
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch {
      return { ok: false, reason: 'network' };
    }
    if (!res.ok) return { ok: false, reason: 'error' };
    try {
      const data = (await res.json()) as { ok?: unknown; reason?: unknown };
      if (data.ok === true) return { ok: true };
      return { ok: false, reason: RELAY_REASONS.find((r) => r === data.reason) ?? 'error' };
    } catch {
      // an HTML page instead of JSON: a wrong URL, or a deployment not open to "Anyone"
      return { ok: false, reason: 'error' };
    }
  },
});
