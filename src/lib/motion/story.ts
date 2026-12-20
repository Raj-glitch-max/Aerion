/**
 * §8.10.1 Pinned story (desktop ≥1024px with motion). One ScrollTrigger pins the section for
 * 4 × 80vh, scrubs the rail and snaps to the five steps. Step rows, Previous and Next scroll to
 * a step's snap point. Screens swap with the §8.10.2 crossfade and replay their sequence.
 */
import { gsap, ScrollTrigger } from './clock';
import { scrollToTarget } from './scroll';
import { playScreen } from '../home/storyScreens';

export function initStoryPin(): void {
  if (!matchMedia('(min-width: 1024px)').matches) return;
  document.querySelectorAll<HTMLElement>('[data-story]').forEach(pin);
}

function pin(section: HTMLElement): void {
  const steps = [...section.querySelectorAll<HTMLButtonElement>('.story-step')];
  const screens = [...section.querySelectorAll<HTMLElement>('[data-screen-wrap]')];
  const rail = section.querySelector<HTMLElement>('.story-rail');
  const n = steps.length;
  if (n < 2 || screens.length !== n) return;
  let current = 0;
  let stop: (() => void) | null = null;

  const show = (i: number, dir: number) => {
    const out = screens[current];
    const inc = screens[i];
    if (!out || !inc || i === current) return;
    stop?.();
    gsap.killTweensOf([out, inc]);
    gsap.to(out, {
      opacity: 0,
      x: -24 * dir,
      duration: 0.3,
      ease: 'aInOut',
      onComplete: () => {
        out.hidden = true;
        gsap.set(out, { clearProps: 'opacity,transform' });
      },
    });
    inc.hidden = false;
    gsap.fromTo(
      inc,
      { opacity: 0, x: 24 * dir },
      {
        opacity: 1,
        x: 0,
        duration: 0.6,
        delay: 0.12,
        ease: 'aOut',
        clearProps: 'opacity,transform',
      },
    );
    stop = playScreen(inc, i);
    current = i;
    steps.forEach((s, k) =>
      k === i ? s.setAttribute('aria-current', 'step') : s.removeAttribute('aria-current'),
    );
  };

  const st = ScrollTrigger.create({
    trigger: section,
    pin: true,
    anticipatePin: 1,
    start: 'top top',
    end: () => `+=${(n - 1) * innerHeight * 0.8}`,
    scrub: true,
    snap: { snapTo: 1 / (n - 1), duration: { min: 0.3, max: 0.5 }, delay: 0.05, ease: 'aInOut' },
    onUpdate: (self) => {
      rail?.style.setProperty('--p', String(Math.max(1 / n, self.progress)));
      const i = Math.round(self.progress * (n - 1));
      if (i !== current) show(i, i > current ? 1 : -1);
    },
    onEnter: () => {
      if (!stop) stop = playScreen(screens[current] ?? section, current);
    },
  });

  const go = (i: number) => {
    const k = Math.max(0, Math.min(n - 1, i));
    const stepPx = (st.end - st.start) / (n - 1);
    scrollToTarget(st.start + k * stepPx, { duration: 0.8 });
  };
  steps.forEach((s, i) => s.addEventListener('click', () => go(i)));
  section.querySelector('[data-story-prev]')?.addEventListener('click', () => go(current - 1));
  section.querySelector('[data-story-next]')?.addEventListener('click', () => go(current + 1));
}
