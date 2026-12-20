/**
 * §8.15 lifecycle. The pagereveal skip for back/forward lives in the inline head gate
 * (reduced.ts) so it is registered before the first frame. On pagehide, motion is torn down;
 * a page restored from the bfcache reloads so it initialises fresh.
 */
export function initTransitions(stop: () => void): void {
  window.addEventListener('pagehide', (e) => {
    stop();
    if (!(e as PageTransitionEvent).persisted) return;
    window.addEventListener('pageshow', () => location.reload(), { once: true });
  });
}
