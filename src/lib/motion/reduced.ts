/**
 * §8.3 Motion gate. Runs inline in <head> before first paint (Base.astro inlines it).
 *
 * - `html.js` always; `html.motion` only when reduced motion is not requested.
 * - `html.save-data` when the browser asks to save data (§6.2 turns the grain off).
 * - Safety net: if the motion bundle has not called `window.__motionReady()` within 3s of
 *   DOMContentLoaded, `html.motion` is removed so nothing stays hidden (§8.1 rule 4).
 *
 * This function is serialised with `.toString()`, so it must be self-contained: no imports,
 * no closures over module scope.
 */
export function motionGate(): void {
  const d = document.documentElement;
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  d.classList.add('js');
  if (!rm) d.classList.add('motion');
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn && conn.saveData) d.classList.add('save-data');

  // §8.15: no view transition when the page comes back from the back/forward cache
  window.addEventListener('pagereveal', (e) => {
    const nav = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    const vt = (e as Event & { viewTransition?: { skipTransition(): void } }).viewTransition;
    if (vt && nav && nav.type === 'back_forward') vt.skipTransition();
  });

  let timer = 0;
  const w = window as Window & { __motionReady?: () => void };
  w.__motionReady = () => {
    clearTimeout(timer);
    timer = -1;
  };
  document.addEventListener('DOMContentLoaded', () => {
    if (timer === -1 || !d.classList.contains('motion')) return;
    timer = window.setTimeout(() => d.classList.remove('motion'), 3000);
  });
}

/** The inline script body for <head>. */
export const motionGateScript = `(${motionGate.toString()})();`;

/** Call once the motion bundle has initialised (Phase 3, clock.ts). Clears the safety net. */
export function markMotionReady(): void {
  (window as Window & { __motionReady?: () => void }).__motionReady?.();
}

/** True when motion is allowed and the safety net has not fired. */
export function motionAllowed(): boolean {
  return document.documentElement.classList.contains('motion');
}
