/**
 * §8.17 Setup bento micro-animations. Each tile plays once on entry, then once per hover with a
 * 1.5s cooldown; nothing loops. Tile C plays twice in total. Counters in tile F count up through
 * the shared counter pass on entry and replay here on hover.
 */
import { gsap, ScrollTrigger } from './clock';
import { tweenNumber } from './counters';

type Play = (tile: HTMLElement) => gsap.core.Timeline;
const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const PLAYS: Record<string, Play> = {
  't-a': (t) =>
    gsap
      .timeline()
      .from(t.querySelectorAll('.mk-site-h'), { y: 8, opacity: 0, duration: 0.6, ease: 'aOut' })
      .from(
        t.querySelectorAll('.mk-site-blocks span'),
        { opacity: 0, duration: 0.5, stagger: 0.06, ease: 'aOut' },
        0.15,
      ),
  't-b': (t) =>
    gsap
      .timeline()
      .fromTo(
        t.querySelectorAll('[data-setup-checks] .ic path'),
        { strokeDashoffset: 24 },
        { strokeDashoffset: 0, duration: 0.3, stagger: 0.25, ease: 'aOut' },
      ),
  't-c': (t) =>
    gsap.timeline().from(t.querySelectorAll('[data-setup-chat] .bub'), {
      y: 12,
      opacity: 0,
      duration: 0.4,
      stagger: 0.4,
      ease: 'aOut',
    }),
  't-d': (t) =>
    gsap.timeline().from(t.querySelectorAll('[data-setup-reminders] li'), {
      y: 16,
      opacity: 0,
      duration: 0.5,
      stagger: 0.12,
      ease: 'aOut',
    }),
  't-e': (t) =>
    gsap.timeline().fromTo(
      t.querySelectorAll('[data-setup-stars] .ic'),
      { color: cssVar('--line') },
      {
        color: cssVar('--signal-ink'),
        duration: 0.12,
        stagger: 0.12,
        ease: 'aInOut',
        clearProps: 'color',
      },
    ),
  't-f': (t) => {
    const line = t.querySelector<SVGPolylineElement>('[data-setup-spark]');
    const len = line?.getTotalLength?.() ?? 400;
    const tl = gsap.timeline();
    if (line)
      tl.fromTo(
        line,
        { strokeDasharray: len, strokeDashoffset: len },
        {
          strokeDashoffset: 0,
          duration: 1.2,
          ease: 'aInOut',
          clearProps: 'strokeDasharray,strokeDashoffset',
        },
      );
    return tl;
  },
};

export function initSetup(): void {
  document.querySelectorAll<HTMLElement>('.h-bento .tile').forEach((tile) => {
    const key = Object.keys(PLAYS).find((k) => tile.classList.contains(k));
    const play = key ? PLAYS[key] : undefined;
    if (!key || !play) return;
    let runs = 0;
    let last = 0;
    let tl: gsap.core.Timeline | null = null;
    const run = (hover: boolean) => {
      if (tl?.isActive()) return;
      if (key === 't-c' && runs >= 2) return;
      if (hover && performance.now() - last < 1500) return;
      runs++;
      tl?.progress(1).kill();
      tl = play(tile);
      tl.eventCallback('onComplete', () => {
        last = performance.now();
      });
      if (hover && key === 't-f')
        tile
          .querySelectorAll<HTMLElement>('[data-counter]')
          .forEach((c) => tweenNumber(c, Number(c.dataset['counter']), { duration: 1.2 }));
    };
    ScrollTrigger.create({
      trigger: tile,
      start: 'top 85%',
      once: true,
      onEnter: () => run(false),
    });
    tile.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') run(true);
    });
  });
}
