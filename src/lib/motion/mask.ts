/**
 * MP §5.5: one ScrollTrigger batch for every `[data-mask]`. Adds `.is-in` once at top 85%; the
 * clip and the 1.06 → 1 scale are CSS transitions (motion.css). Never used on the first-viewport
 * hero visual or inside a pinned section; the markup only puts `data-mask` where it is allowed.
 */
import { ScrollTrigger } from './clock';

export function initMask(): void {
  const els = document.querySelectorAll<HTMLElement>('[data-mask]');
  if (!els.length) return;
  ScrollTrigger.batch(els, {
    start: 'top 85%',
    once: true,
    onEnter: (batch) => batch.forEach((el) => el.classList.add('is-in')),
  });
}
