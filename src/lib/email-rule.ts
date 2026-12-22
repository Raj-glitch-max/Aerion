/**
 * The one rule for an email address, on every form and in the Worker. It is the rule the mail
 * relay applies (ops/mail-relay/Code.gs), so an address a form accepts is one the relay can send
 * to or set as Reply-To.
 */
export const EMAIL_RE = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;
