/**
 * §8.5 heading reveals and §8.7 the standard section entrance. One timeline per section,
 * triggered once at `top 80%`:
 *
 *   0ms   index rule draws (.idx-rule)             250ms [data-reveal="visual"]
 *   80ms  index text fades ([data-reveal="idx"])   300ms [data-reveal="lead"] / "body"
 *   100ms H1/H2 lines rise ([data-split])          350ms [data-reveal="item"] + .cols rules
 *   400ms [data-reveal="cta"]                      500ms [data-reveal="micro"] gets `reveal:micro`
 *
 * `[data-reveal="row"]` (long lists, FAQ) has its own trigger at `top 90%`. Any other
 * `[data-reveal]` outside a section fades and rises on its own. Elements get their start state
 * from JS here (the CSS pre-state in motion.css only covers the gap before init), and every
 * tween clears its inline styles on completion so nothing can end hidden.
 */
import { gsap, ScrollTrigger, SplitText } from './clock';
import { colsDraw } from './hairlines';

const isDeva = (el: Element) => /^(mr|hi)\b/.test(el.closest('[lang]')?.getAttribute('lang') ?? '');
const done = (el: Element) => el.classList.add('is-in');
const CLEAR = 'opacity,transform,visibility';

/** Prepare a heading: split into masked lines and push them down (or fade, for Devanagari). */
function prepHeading(el: HTMLElement): (tl: gsap.core.Timeline, at: number) => void {
  if (isDeva(el)) {
    gsap.set(el, { opacity: 0, y: 12 });
    done(el);
    return (tl, at) => tl.to(el, { opacity: 1, y: 0, duration: 0.6, clearProps: CLEAR }, at);
  }
  let finished = false;
  const split = SplitText.create(el, {
    type: 'lines',
    mask: 'lines',
    linesClass: 'ln-line',
    autoSplit: true,
    onSplit(self) {
      if (!finished) gsap.set(self.lines, { yPercent: 100 });
    },
  });
  done(el);
  // A script that rewrites the heading (vertical hero language switch) first asks for the
  // original markup back, so split line wrappers never get mixed into new copy (D-075).
  el.addEventListener(
    'aerion:unsplit',
    () => {
      if (finished) return;
      finished = true;
      gsap.killTweensOf(split.lines);
      split.revert();
    },
    { once: true },
  );
  return (tl, at) =>
    tl.call(
      () => {
        if (finished) return;
        gsap.to(split.lines, {
          yPercent: 0,
          duration: 0.8,
          stagger: 0.06,
          onComplete: () => {
            finished = true;
            split.revert();
          },
        });
      },
      [],
      at,
    );
}

function fadeIn(
  tl: gsap.core.Timeline,
  els: HTMLElement[],
  at: number,
  from: gsap.TweenVars,
  opts: { duration?: number; stagger?: number; max?: number } = {},
): void {
  if (!els.length) return;
  const max = opts.max ?? els.length;
  const head = els.slice(0, max);
  const rest = els.slice(max);
  gsap.set(els, from);
  els.forEach(done);
  const to = { opacity: 1, y: 0, scale: 1, duration: opts.duration ?? 0.6, clearProps: CLEAR };
  tl.to(head, { ...to, stagger: opts.stagger ?? 0 }, at);
  if (rest.length) tl.to(rest, to, at + max * (opts.stagger ?? 0));
}

/** Direct descendants that belong to this section, not to a nested one. */
const own = <T extends Element>(sec: Element, sel: string) =>
  [...sec.querySelectorAll<T>(sel)].filter(
    (el) => el.closest('[data-sec], .sec, [data-footer]') === sec,
  );

export function initReveals(): void {
  const sections = [
    ...document.querySelectorAll<HTMLElement>('main .sec, main [data-sec], footer[data-footer]'),
  ];
  for (const sec of sections) {
    const tl = gsap.timeline({ paused: true });
    const rule = own<HTMLElement>(sec, '.idx-rule')[0];
    if (rule) {
      gsap.set(rule, { scaleX: 0, transformOrigin: 'left center' });
      done(rule);
      tl.to(rule, { scaleX: 1, duration: 0.9, clearProps: 'transform' }, 0);
    }
    fadeIn(tl, own(sec, '[data-reveal="idx"]'), 0.08, { opacity: 0 }, { duration: 0.4 });
    own<HTMLElement>(sec, '[data-split]').forEach((h, i) => prepHeading(h)(tl, 0.1 + i * 0.1));
    fadeIn(
      tl,
      own(sec, '[data-reveal="visual"]'),
      0.25,
      { opacity: 0, y: 24, scale: 0.985 },
      {
        duration: 0.9,
      },
    );
    fadeIn(tl, own(sec, '[data-reveal="lead"], [data-reveal="body"]'), 0.3, { opacity: 0, y: 12 });
    fadeIn(
      tl,
      own(sec, '[data-reveal="item"]'),
      0.35,
      { opacity: 0, y: 16 },
      {
        stagger: 0.06,
        max: 8,
      },
    );
    fadeIn(tl, own(sec, '[data-reveal="cta"]'), 0.4, { opacity: 0, y: 12 }, { stagger: 0.06 });
    const micro = own<HTMLElement>(sec, '[data-reveal="micro"]');
    if (micro.length)
      tl.call(
        () => micro.forEach((m) => m.dispatchEvent(new CustomEvent('reveal:micro'))),
        [],
        0.5,
      );
    const grids = own<HTMLElement>(sec, '.cols');
    if (tl.getChildren().length === 0 && grids.length === 0) continue;
    // A section can start later and wait (e.g. the CTA pin drop, §8.16: H2 at 900ms).
    const start = sec.dataset['revealStart'] ?? 'top 80%';
    const delay = Number(sec.dataset['revealDelay'] ?? 0);
    ScrollTrigger.create({
      trigger: sec,
      start,
      once: true,
      onEnter: () => {
        grids.forEach((g) => {
          const d = colsDraw(g);
          if (d) tl.add(d, 0.35);
        });
        if (delay > 0) gsap.delayedCall(delay, () => tl.play());
        else tl.play();
      },
    });
  }

  // Rows that enter later (long lists, FAQ): their own trigger.
  document.querySelectorAll<HTMLElement>('[data-reveal="row"]').forEach((el) => {
    gsap.set(el, { opacity: 0, y: 16 });
    done(el);
    gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: 0.6,
      clearProps: CLEAR,
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });

  // Anything left over (outside a section) fades and rises on its own.
  document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)').forEach((el) => {
    gsap.set(el, { opacity: 0, y: 12 });
    done(el);
    gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: 0.6,
      clearProps: CLEAR,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });
}

/**
 * Footer wordmark mask reveal (§8.18): yPercent 100 → 0, 1200ms, once. The sign-off then fades
 * up 12px over 400ms, 600ms after the wordmark starts: the last thing that moves (MP §7.4).
 */
export function initFooterWord(): void {
  const word = document.querySelector<HTMLElement>('.ft-word');
  if (!word) return;
  const sign = document.querySelector<HTMLElement>('[data-signoff]');
  const tl = gsap.timeline({
    scrollTrigger: { trigger: word.parentElement ?? word, start: 'top 95%', once: true },
  });
  tl.fromTo(word, { yPercent: 100 }, { yPercent: 0, duration: 1.2, clearProps: 'transform' }, 0);
  if (sign)
    tl.fromTo(
      sign,
      { autoAlpha: 0, y: 12 },
      { autoAlpha: 1, y: 0, duration: 0.4, clearProps: 'opacity,visibility,transform' },
      0.6,
    );
}
