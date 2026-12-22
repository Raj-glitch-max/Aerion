/**
 * The hero's own small movement. One labelled beacon after another lights up: found, booked,
 * reminded. It works on every form of the hero (live scene, still picture, phone drawing), rests
 * while the hero is out of view or the tab is hidden, and the button stops it for good (WCAG 2.2.2).
 */
import { gsap } from './clock';
import { iconSwap } from './micro';
import { D, EASE_INOUT, EASE_OUT } from './tokens';

/** seconds from one beacon to the next, and how long a label stays lit */
const EVERY = 2.6;
const LIT = 1.3;
const LABELS = 3;

export interface HeroLife {
  /** the intro is over, the movement may start */
  begin(): void;
  /** is the hero in view, in a visible tab? */
  see(seen: boolean): void;
  stop(): void;
}

function light(host: HTMLElement, k: number): void {
  host.querySelectorAll(`[data-wave="${String(k)}"]`).forEach((el) => {
    const duration = LIT * 1000;
    el.animate({ transform: ['scale(.2)', 'scale(1)'] }, { duration, easing: EASE_OUT });
    el.animate(
      { opacity: [0.9, 0], visibility: ['visible', 'visible'] },
      { duration, easing: EASE_INOUT },
    );
  });
  // the drawing's beacon head; the live scene swells its own
  host.querySelectorAll(`[data-head="${String(k)}"]`).forEach((el) => {
    el.animate(
      { transform: ['scale(1)', 'scale(1.4)', 'scale(1)'] },
      { duration: D.pulse * 1000, easing: EASE_INOUT },
    );
  });
  host.querySelectorAll('[data-tag]').forEach((el) => {
    el.classList.toggle('is-lit', el.getAttribute('data-tag') === String(k));
  });
}

export function heroLife(
  host: HTMLElement,
  on: { light?: (k: number) => void; run?: (running: boolean) => void } = {},
): HeroLife {
  const button = host.parentElement?.querySelector<HTMLButtonElement>('[data-hero-pause]');
  let wanted = true;
  let seen = true;
  let begun = false;
  let running = false;
  let k = 0;
  let next: gsap.core.Tween | undefined;

  const off = () => host.querySelectorAll('.is-lit').forEach((el) => el.classList.remove('is-lit'));
  const step = () => {
    light(host, k);
    on.light?.(k);
    k = (k + 1) % LABELS;
    next = gsap.delayedCall(LIT, () => {
      off();
      next = gsap.delayedCall(EVERY - LIT, step);
    });
  };
  const update = () => {
    const now = wanted && seen && begun;
    if (now === running) return;
    running = now;
    next?.kill();
    off();
    if (running) next = gsap.delayedCall(0.5, step);
    on.run?.(running);
  };

  if (button) {
    button.hidden = false;
    button.addEventListener('click', () => {
      wanted = !wanted;
      button.setAttribute('aria-label', wanted ? 'Pause the animation' : 'Play the animation');
      const icons = button.querySelector('[data-iswap]');
      if (icons) iconSwap(icons, wanted ? 0 : 1);
      update();
    });
  }
  return {
    begin: () => {
      begun = true;
      update();
    },
    see: (now) => {
      seen = now;
      update();
    },
    stop: () => {
      begun = false;
      update();
    },
  };
}
