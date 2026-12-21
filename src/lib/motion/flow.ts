/**
 * §8.18 Flow diagram (WhatsApp 02). Connectors draw in --signal (stroke-dashoffset), scrubbed
 * from `top 75%` to `center 50%` of the list. Each node rises 12px as its incoming connector
 * reaches it. A 6px dot travels each connector once when it finishes drawing (600ms aInOut);
 * the dots are horizontal-only (hidden on the vertical mobile layout).
 */
import { gsap } from './clock';
import { animate, EASE_INOUT } from '../ui/motion-lite';

function travel(dot: HTMLElement | null): void {
  if (!dot || dot.dataset['done'] || getComputedStyle(dot).display === 'none') return;
  dot.dataset['done'] = '1';
  void animate(
    dot,
    [
      { left: '0px', opacity: 1 },
      { left: 'calc(100% - 6px)', opacity: 1, offset: 0.9 },
      { left: 'calc(100% - 6px)', opacity: 0 },
    ],
    { duration: 600, easing: EASE_INOUT },
  );
}

export function initFlow(): void {
  document.querySelectorAll<HTMLElement>('[data-flow]').forEach((ol) => {
    const steps = [...ol.querySelectorAll<HTMLElement>('.flow-step')].slice(1);
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: ol, start: 'top 75%', end: 'center 50%', scrub: true },
    });
    steps.forEach((li) => {
      const node = li.querySelector<HTMLElement>('[data-flow-node]');
      const lines = li.querySelectorAll('.wire-on');
      const dot = li.querySelector<HTMLElement>('.wire-dot');
      if (node) gsap.set(node, { y: 12 });
      tl.to(lines, { strokeDashoffset: 0, duration: 1 });
      tl.call(() => travel(dot), [], '>');
      if (node) tl.to(node, { y: 0, duration: 0.5 }, '>-0.15');
    });
  });
}
