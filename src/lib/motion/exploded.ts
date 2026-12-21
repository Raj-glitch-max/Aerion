/**
 * MP §6.1: scrub the Home 05 sheets from stacked (12 units apart) to exploded (72 apart), then
 * draw the axis, pop the dots and bring in the labels. Scrolling back re-stacks. The markup is the
 * end state; Save-Data keeps it static (MP §9). Linear mapping is allowed for scrubs (§3.7).
 */
import { gsap } from './clock';

export function initExploded(): void {
  const band = document.querySelector<HTMLElement>('[data-exploded]');
  if (!band || document.documentElement.classList.contains('save-data')) return;
  const sheets = [...band.querySelectorAll<SVGGElement>('[data-xv-sheet]')];
  const axis = band.querySelector('[data-xv-axis]');
  const dots = band.querySelectorAll('[data-xv-dot]');
  const labels = [...band.querySelectorAll<HTMLElement>('[data-xv-label]')].reverse();
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: band, start: 'top 80%', end: 'top 35%', scrub: 0.8 },
  });
  sheets.forEach((s) =>
    tl.fromTo(s, { y: +(s.dataset.y0 ?? 0) }, { y: +(s.dataset.y1 ?? 0), duration: 0.6 }, 0),
  );
  if (axis)
    tl.fromTo(axis, { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.3 }, 0.5);
  tl.fromTo(
    dots,
    { scale: 0, transformOrigin: '50% 50%' },
    { scale: 1, duration: 0.15, stagger: 0.07 },
    0.55,
  ).fromTo(
    labels,
    // revealed by a clip, never by opacity: text keeps its full contrast at every scroll position
    { clipPath: 'inset(0 0 100% 0)', y: 8 },
    { clipPath: 'inset(0 0 0% 0)', y: 0, duration: 0.2, stagger: 0.08 },
    0.6,
  );
}
