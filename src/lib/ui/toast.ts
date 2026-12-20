/** §7.20 Toast: rise 12px and fade in (280ms), out after 4s (200ms fade). role="status".
 *  An optional link (e.g. "message us on WhatsApp") is appended after the message. */
export function toast(message: string, ms = 4000, link?: { href: string; label: string }): void {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast enter';
  el.textContent = message;
  if (link) {
    const a = document.createElement('a');
    a.className = 'ln';
    a.href = link.href;
    a.textContent = link.label;
    el.append(' ', a);
  }
  host.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('enter')));
  window.setTimeout(() => {
    el.classList.add('leave');
    window.setTimeout(() => el.remove(), 220);
  }, ms);
}
