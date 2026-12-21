/**
 * §8.4 One clock: GSAP's ticker drives Lenis (and later Three.js). Lenis runs only with a fine
 * pointer and motion allowed; touch keeps native scrolling.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import Lenis from 'lenis';
import { registerScroller } from './scroll';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
// MP §11 loops.spec: automated test browsers can inspect the global timeline
if (navigator.webdriver) (window as unknown as { gsap: typeof gsap }).gsap = gsap;
CustomEase.create('aOut', '.22,1,.36,1');
CustomEase.create('aInOut', '.65,0,.35,1');
gsap.defaults({ ease: 'aOut', overwrite: 'auto' });
ScrollTrigger.config({ ignoreMobileResize: true });

export { gsap, ScrollTrigger, SplitText };
export let lenis: Lenis | null = null;

/** Hook for per-frame work (Three.js in Phase 6). Returns an unsubscribe function. */
export const onFrame = (fn: (t: number, dt: number) => void): (() => void) => {
  gsap.ticker.add(fn);
  return () => gsap.ticker.remove(fn);
};

const NAV_OFFSET = -88;

export function startClock(): void {
  const fine = matchMedia('(pointer: fine)').matches;
  // D-110 (MP §12): smoothing moves every scroll frame onto the main thread; a device below
  // the hero's capability line (§9.11: < 4 cores, or Save-Data) keeps the threaded native scroll
  const capable =
    (navigator.hardwareConcurrency ?? 2) >= 4 &&
    !document.documentElement.classList.contains('save-data');
  if (!fine || !capable || lenis) return;
  const l = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false, wheelMultiplier: 1 });
  lenis = l;
  l.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => l.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  const aInOut = gsap.parseEase('aInOut');
  registerScroller((target, opts) =>
    l.scrollTo(target, {
      offset: opts.offset ?? 0,
      duration: opts.duration ?? 1.2,
      easing: aInOut,
    }),
  );
  // Overlays (mobile menu, mega panel, modals) announce themselves (§8.4).
  let locks = 0;
  document.addEventListener('aerion:lock', (e) => {
    locks = Math.max(0, locks + ((e as CustomEvent<boolean>).detail ? 1 : -1));
    if (locks > 0) l.stop();
    else l.start();
  });
}

/** In-page anchors scroll with Lenis (or natively), then focus the target and update the hash. */
export function initAnchors(): void {
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const id = decodeURIComponent(a.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    const isSkip = a.classList.contains('skip');
    if (isSkip || !lenis) {
      target.scrollIntoView({ block: 'start' });
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    } else {
      lenis.scrollTo(target, {
        // a link may set its own offset: the legal TOC uses 0 and lets the root's scroll-padding
        // (88px) plus the headings' 8px scroll-margin place the clause 96px down (D-094)
        offset: a.dataset['offset'] ? Number(a.dataset['offset']) : NAV_OFFSET,
        duration: 1.2,
        easing: gsap.parseEase('aInOut'),
      });
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
    history.replaceState(null, '', `#${id}`);
  });
}

/** One debounced ScrollTrigger.refresh() after fonts load or an island changes layout. */
let refreshTimer = 0;
export function requestRefresh(): void {
  clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
}

/** §8.15 lifecycle: tear everything down on pagehide; a bfcache restore re-inits. */
export function stopClock(): void {
  ScrollTrigger.getAll().forEach((t) => t.kill());
  lenis?.destroy();
  lenis = null;
  registerScroller(null);
}
