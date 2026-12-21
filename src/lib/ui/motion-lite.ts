/**
 * Tier 3 state changes without GSAP (§8.1, §16.2: interactivity must not need GSAP under
 * reduced motion). Uses the Web Animations API with the two system curves; every call cancels
 * the element's running animations first, so rapid input interrupts cleanly.
 */
export const EASE_OUT = 'cubic-bezier(.22,1,.36,1)';
export const EASE_INOUT = 'cubic-bezier(.65,0,.35,1)';

export const reduced = (): boolean =>
  !document.documentElement.classList.contains('motion') ||
  matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animate(
  el: Element,
  frames: Keyframe[],
  opts: KeyframeAnimationOptions,
): Promise<void> {
  el.getAnimations().forEach((a) => a.cancel());
  if (reduced() || typeof el.animate !== 'function') return Promise.resolve();
  const a = el.animate(frames, { fill: 'none', ...opts });
  return a.finished.then(
    () => undefined,
    () => undefined,
  );
}

/** Solve one of the two system curves for progress t (0–1), for rAF number tweens. */
function curve(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, u: number) =>
    3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  return (t) => {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < t) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const OUT = curve(0.22, 1, 0.36, 1);
const running = new WeakMap<object, number>();

/**
 * §8.8 number tween without GSAP: old → new over `ms` on the aOut curve, whole numbers only.
 * A new call on the same key cancels the running one. Reduced motion jumps to the end.
 */
export function tweenNumber(
  key: object,
  from: number,
  to: number,
  ms: number,
  onUpdate: (v: number) => void,
): Promise<void> {
  const prev = running.get(key);
  if (prev) cancelAnimationFrame(prev);
  if (reduced() || from === to) {
    onUpdate(to);
    return Promise.resolve();
  }
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      onUpdate(Math.round(from + (to - from) * OUT(p)));
      if (p < 1) running.set(key, requestAnimationFrame(step));
      else {
        running.delete(key);
        done();
      }
    };
    running.set(key, requestAnimationFrame(step));
  });
}
