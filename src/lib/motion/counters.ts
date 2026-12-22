/** §8.8 Number tweens. The server renders the final value; this only animates towards it. */
import { gsap, ScrollTrigger } from './clock';

/** Tween an element's number from `from` to `to`, writing prefix + value + suffix. */
export function tweenNumber(
  el: HTMLElement,
  to: number,
  opts: { from?: number; duration?: number; delay?: number } = {},
): gsap.core.Tween {
  const prefix = el.dataset['prefix'] ?? '';
  const suffix = el.dataset['suffix'] ?? '';
  const obj = { v: opts.from ?? 0 };
  return gsap.to(obj, {
    v: to,
    duration: opts.duration ?? 1.2,
    delay: opts.delay ?? 0,
    ease: 'aOut',
    snap: { v: 1 },
    onUpdate: () => {
      el.textContent = `${prefix}${obj.v}${suffix}`;
    },
  });
}

/** Every `[data-counter]` counts up from 0 on entry, once. */
export function initCounters(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-counter]').forEach((el) => {
    if (el.dataset['counterInit']) return;
    el.dataset['counterInit'] = '1';
    const to = Number(el.dataset['counter']);
    if (!Number.isFinite(to)) return;
    const duration = Number(el.dataset['duration'] ?? 1.2);
    const delay = Number(el.dataset['delay'] ?? 0);
    const prefix = el.dataset['prefix'] ?? '';
    const suffix = el.dataset['suffix'] ?? '';
    el.textContent = `${prefix}0${suffix}`;
    ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      once: true,
      onEnter: () => {
        tweenNumber(el, to, { duration, delay });
      },
    });
  });
}
