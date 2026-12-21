/**
 * §8.10.3 Story on mobile/tablet and without motion: a native scroll-snap track. The rail
 * follows scrollLeft (rAF-throttled); a card's screen sequence plays once it is ≥60% visible
 * in the track and resets when it leaves. Under reduced motion screens stay in their final state.
 */
import { reduced } from '../ui/motion-lite';
import { playScreen } from './storyScreens';

export function trackRail(track: HTMLElement, rail: HTMLElement | null): void {
  if (!rail) return;
  // The rail runs from the first snap stop to the last. Cards that snap to centre leave the last
  // stop before the end of the scroll range: Safari, Firefox and a finger all stop there.
  const items = [...track.querySelectorAll<HTMLElement>('li, .story-card, .h-card')].filter(
    (el) => getComputedStyle(el).scrollSnapAlign !== 'none',
  );
  let from = 0;
  let to = 0;
  const measure = () => {
    const max = track.scrollWidth - track.clientWidth;
    const tr = track.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0;
    const stop = (el: HTMLElement | undefined) => {
      if (!el) return 0;
      const r = el.getBoundingClientRect();
      const left = r.left - tr.left + track.scrollLeft;
      const x =
        getComputedStyle(el).scrollSnapAlign.split(' ').pop() === 'start'
          ? left - pad
          : left + r.width / 2 - track.clientWidth / 2;
      return Math.max(0, Math.min(max, x));
    };
    from = items.length > 1 ? stop(items[0]) : 0;
    to = items.length > 1 ? stop(items[items.length - 1]) : max;
  };
  let raf = 0;
  const set = () => {
    raf = 0;
    const span = to - from;
    const p = span > 0 ? (track.scrollLeft - from) / span : 0;
    rail.style.setProperty('--p', String(Math.min(1, Math.max(0, Math.round(p * 1000) / 1000))));
  };
  track.addEventListener(
    'scroll',
    () => {
      if (!raf) raf = requestAnimationFrame(set);
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    measure();
    set();
  }).observe(track);
  measure();
  set();
}

export function initStoryTrack(section: HTMLElement): void {
  const track = section.querySelector<HTMLElement>('[data-story-track]');
  if (!track) return;
  trackRail(track, section.querySelector<HTMLElement>('.story-track-rail'));
  const cards = [...track.querySelectorAll<HTMLElement>('.story-card')];
  const stops = new Map<HTMLElement, () => void>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const card = e.target as HTMLElement;
        const i = cards.indexOf(card);
        if (e.isIntersecting && e.intersectionRatio >= 0.6) {
          if (!stops.has(card) && !reduced() && track.offsetParent !== null) {
            const screen = card.querySelector<HTMLElement>('.ps');
            if (screen) stops.set(card, playScreen(screen, i));
          }
        } else if (stops.has(card)) {
          stops.get(card)?.();
          stops.delete(card);
        }
      }
    },
    { root: track, threshold: [0, 0.6] },
  );
  cards.forEach((c) => io.observe(c));
}
