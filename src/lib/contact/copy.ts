/**
 * §8.18 copy-to-clipboard with MP §5.1 and §5.3: the copy icon crossfades to ✓ (held 1.6s), the
 * button pulses once, and a toast says "Email copied".
 */
import { toast } from '../ui/toast';
import { iconSwap, pulse } from '../motion/micro';

export function initCopy(btn: HTMLButtonElement): void {
  if (btn.dataset['ready']) return;
  btn.dataset['ready'] = '1';
  btn.addEventListener('click', async () => {
    const text = btn.dataset['copy'] ?? '';
    // state first (§4.13): the icon and the pulse show at once, the clipboard write follows
    const box = btn.querySelector('[data-iswap]');
    if (box) iconSwap(box, 1, 1600);
    pulse(btn);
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
    toast(btn.dataset['copied'] ?? 'Email copied', 2000);
  });
}
