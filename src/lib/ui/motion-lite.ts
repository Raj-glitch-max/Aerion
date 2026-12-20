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
