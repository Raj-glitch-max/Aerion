/**
 * §8.10.3 Story on mobile/tablet and without motion: a native scroll-snap track. The rail
 * follows scrollLeft (rAF-throttled); a card's screen sequence plays once it is ≥60% visible
 * in the track and resets when it leaves. Under reduced motion screens stay in their final state.
 */
import { reduced } from '../ui/motion-lite';
import { playScreen } from './storyScreens';

export function trackRail(track: HTMLElement, rail: HTMLElement | null): void {
  if (!rail) return;
  let raf = 0;
  const set = () => {
    raf = 0;
    const max = track.scrollWidth - track.clientWidth;
    rail.style.setProperty('--p', String(max > 0 ? Math.min(1, track.scrollLeft / max) : 0));
  };
  track.addEventListener(
    'scroll',
    () => {
      if (!raf) raf = requestAnimationFrame(set);
    },
    { passive: true },
  );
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
