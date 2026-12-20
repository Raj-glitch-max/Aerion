/**
 * §8.10.2 Internal sequences of the five story screens. WAAPI + timers, no GSAP, so the mobile
 * track can use them without the motion bundle. `play()` puts the screen in its start state and
 * runs the sequence; the returned function stops it and restores the final (server) state, so
 * re-entering a screen replays it. Never called under reduced motion: screens stay final.
 */
import { EASE_OUT, EASE_INOUT } from '../ui/motion-lite';

type Stop = () => void;

const q = <T extends Element = HTMLElement>(root: Element, sel: string) => [
  ...root.querySelectorAll<T & HTMLElement>(sel),
];

function runner() {
  const timers: number[] = [];
  const anims: Animation[] = [];
  const cleanups: Stop[] = [];
  return {
    at(ms: number, fn: () => void) {
      timers.push(window.setTimeout(fn, ms));
    },
    anim(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
      const a = el.animate(frames, { fill: 'both', ...opts });
      anims.push(a);
      return a;
    },
    hide(els: HTMLElement[]) {
      els.forEach((e) => (e.style.opacity = '0'));
      cleanups.push(() => els.forEach((e) => (e.style.opacity = '')));
    },
    onStop(fn: Stop) {
      cleanups.push(fn);
    },
    stop() {
      timers.forEach(clearTimeout);
      anims.forEach((a) => a.cancel());
      cleanups.forEach((f) => f());
      timers.length = anims.length = cleanups.length = 0;
    },
  };
}

const rise = (y: number, ms: number, curve = EASE_OUT): [Keyframe[], KeyframeAnimationOptions] => [
  [
    { opacity: 0, transform: `translateY(${y}px)` },
    { opacity: 1, transform: 'none' },
  ],
  { duration: ms, easing: curve },
];

function typingDots(body: Element): HTMLElement {
  const t = document.createElement('div');
  t.className = 'typing';
  t.setAttribute('aria-hidden', 'true');
  t.innerHTML = '<span></span><span></span><span></span>';
  body.appendChild(t);
  return t;
}

function search(s: HTMLElement, r: ReturnType<typeof runner>): void {
  const query = s.querySelector<HTMLElement>('[data-seq="query"]');
  const caret = s.querySelector<HTMLElement>('.ss-caret');
  const sugg = q(s, '[data-seq="sugg"]');
  const eb = q(s, '.eb');
  if (!query) return;
  const full = query.dataset['text'] ?? query.textContent ?? '';
  query.textContent = '';
  r.onStop(() => (query.textContent = full));
  r.hide([...sugg, ...eb]);
  // two blinks, then steady (never endless)
  if (caret)
    r.anim(caret, [{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }], {
      duration: 500,
      iterations: 2,
    });
  let t = 300;
  for (let i = 1; i <= full.length; i++) {
    r.at(t, () => (query.textContent = full.slice(0, i)));
    t += 70 + (Math.random() * 40 - 20);
  }
  [...eb, ...sugg].forEach((el, i) =>
    r.at(t + 100 + i * 60, () => {
      el.style.opacity = '';
      r.anim(el, ...rise(6, 360));
    }),
  );
}

function map(s: HTMLElement, r: ReturnType<typeof runner>): void {
  const pins = q(s, '[data-seq="pin"]');
  const me = s.querySelector<HTMLElement>('[data-seq="pin-me"]');
  const card = s.querySelector<HTMLElement>('.ss-card');
  r.anim(s, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: EASE_OUT });
  r.hide([...pins, ...(me ? [me] : []), ...(card ? [card] : [])]);
  pins.forEach((p, i) =>
    r.at(200 + i * 80, () => {
      p.style.opacity = '';
      r.anim(p, ...rise(-12, 400));
    }),
  );
  if (me) {
    r.at(200 + pins.length * 80, () => {
      me.style.opacity = '';
      me.classList.add('is-grey');
      r.anim(me, ...rise(-12, 400));
    });
    r.onStop(() => me.classList.remove('is-grey'));
    r.at(700, () => {
      me.classList.remove('is-grey');
      r.anim(me, [{ translate: '0 0' }, { translate: '0 -6px' }], {
        duration: 400,
        easing: EASE_OUT,
      });
      const ring = document.createElement('span');
      ring.className = 'ss-ring';
      me.appendChild(ring);
      r.onStop(() => ring.remove());
      r.anim(
        ring,
        [
          { transform: 'scale(1)', opacity: 0.6 },
          { transform: 'scale(1.6)', opacity: 0 },
        ],
        { duration: 800, easing: EASE_OUT },
      );
    });
  }
  if (card)
    r.at(900, () => {
      card.style.opacity = '';
      r.anim(card, ...rise(12, 500));
    });
}

function site(s: HTMLElement, r: ReturnType<typeof runner>): void {
  const page = s.querySelector<HTMLElement>('[data-seq="site"]');
  const chip = s.querySelector<HTMLElement>('[data-seq="chip"]');
  if (chip) r.hide([chip]);
  if (page) {
    const over = Math.max(0, page.scrollHeight - s.clientHeight);
    r.at(400, () =>
      r.anim(page, [{ transform: 'none' }, { transform: `translateY(${-0.6 * over}px)` }], {
        duration: 2400,
        easing: EASE_INOUT,
      }),
    );
  }
  if (chip)
    r.at(600, () => {
      chip.style.opacity = '';
      r.anim(chip, ...rise(6, 400));
    });
}

/** Chat screens: each item appears at its time; typing dots fill the gaps before bot replies. */
function chat(
  s: HTMLElement,
  r: ReturnType<typeof runner>,
  plan: { at: number; typing?: number }[],
): void {
  const body = s.querySelector<HTMLElement>('.ss-chat-b');
  const items = q(s, '[data-seq="msg"]');
  if (!body) return;
  r.hide(items);
  items.forEach((el, i) => {
    const p = plan[i];
    if (!p) return;
    if (p.typing !== undefined) {
      const start = p.typing;
      r.at(start, () => {
        const dots = typingDots(body);
        r.onStop(() => dots.remove());
        r.at(p.at - start, () => dots.remove());
      });
    }
    r.at(p.at, () => {
      el.style.opacity = '';
      r.anim(el, ...rise(12, 280));
      const tick = el.querySelector('.ss-tick path');
      if (tick)
        r.anim(tick, [{ strokeDashoffset: 24 }, { strokeDashoffset: 0 }], {
          duration: 400,
          easing: EASE_OUT,
        });
      el.querySelectorAll('.ss-slot.is-on').forEach((c) => {
        c.classList.remove('is-on');
        r.onStop(() => c.classList.add('is-on'));
        r.at(1800 - p.at, () => {
          c.classList.add('is-on');
          r.anim(
            c,
            [{ transform: 'scale(1)' }, { transform: 'scale(.98)' }, { transform: 'scale(1)' }],
            {
              duration: 160,
              easing: EASE_INOUT,
            },
          );
        });
      });
      const stars = q(el, '.ss-stars .ic');
      stars.forEach((st, k) => {
        st.classList.add('is-off');
        r.onStop(() => st.classList.remove('is-off'));
        r.at(1300 - p.at + k * 120, () => {
          st.classList.remove('is-off');
          r.anim(
            st,
            [{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }],
            {
              duration: 240,
              easing: EASE_INOUT,
            },
          );
        });
      });
    });
  });
}

// booked: me 0 · typing 400 → bot 1000 + slots 1000 · tapped 11:30 at 1800 · typing 2200 → 2800
const BOOKED = [
  { at: 0 },
  { at: 1000, typing: 400 },
  { at: 1000 },
  { at: 1800 },
  { at: 2800, typing: 2200 },
];
// reminded: reminder 0 · reply · review request 900 · stars from 1300
const REMINDED = [{ at: 0 }, { at: 0 }, { at: 450 }, { at: 900 }, { at: 900 }];

/** Start screen `i` (0–4) inside `root`; returns a stop/reset function. */
export function playScreen(root: HTMLElement, i: number): Stop {
  const s = root.querySelector<HTMLElement>('[data-screen]') ?? root;
  const r = runner();
  if (i === 0) search(s, r);
  else if (i === 1) map(s, r);
  else if (i === 2) site(s, r);
  else if (i === 3) chat(s, r, BOOKED);
  else chat(s, r, REMINDED);
  return () => r.stop();
}
