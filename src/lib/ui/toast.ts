/** §7.20 Toast: rise 12px and fade in (280ms), out after 4s (200ms fade). role="status". */
export function toast(message: string, ms = 4000): void {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast enter';
  el.textContent = message;
  host.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('enter')));
  window.setTimeout(() => {
    el.classList.add('leave');
    window.setTimeout(() => el.remove(), 220);
  }, ms);
}
