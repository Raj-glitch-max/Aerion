/**
 * Shared scroll helper. Lenis registers itself here when it runs (§8.4); otherwise native
 * scrolling is used. Kept free of GSAP so any island can import it cheaply.
 */
export interface ScrollOpts {
  offset?: number;
  duration?: number;
}
type Scroller = (target: HTMLElement | number, opts: ScrollOpts) => void;

let impl: Scroller | null = null;

export function registerScroller(fn: Scroller | null): void {
  impl = fn;
}

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scroll to an element or y position, then (for elements) move focus there without a jump. */
export function scrollToTarget(target: HTMLElement | number, opts: ScrollOpts = {}): void {
  const offset = opts.offset ?? 0;
  if (impl) impl(target, { ...opts, offset });
  else {
    const y =
      typeof target === 'number' ? target : target.getBoundingClientRect().top + scrollY + offset;
    window.scrollTo({ top: Math.max(0, y), behavior: reduce() ? 'auto' : 'smooth' });
  }
  if (typeof target !== 'number') {
    if (!target.hasAttribute('tabindex') && !target.matches('a, button, input, select, textarea'))
      target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}
