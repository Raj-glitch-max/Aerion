/**
 * §8.18 copy-to-clipboard: ✓ replaces the copy icon for 1.6s (160ms crossfade in CSS) and a toast
 * says "Email copied". A [placeholder] address copies as-is.
 */
import { toast } from '../ui/toast';

export function initCopy(btn: HTMLButtonElement): void {
  if (btn.dataset['ready']) return;
  btn.dataset['ready'] = '1';
  let timer = 0;
  btn.addEventListener('click', async () => {
    const text = btn.dataset['copy'] ?? '';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    btn.classList.add('is-done');
    toast('Email copied', 2000);
    clearTimeout(timer);
    timer = window.setTimeout(() => btn.classList.remove('is-done'), 1600);
  });
}
