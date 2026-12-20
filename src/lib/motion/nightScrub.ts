/**
 * §8.9 Paper ↔ night scrub. Five colour variables on <html> drive every surface while
 * `html.scrub` is set (motion.css). Contiguous night runs (e.g. CTA + footer) count as one
 * block. Each boundary maps 40vh of scroll linearly onto t (paper→night: top 70% → top 30%;
 * night→paper: bottom 70% → bottom 30%). Without motion the sections keep their class colours.
 */
import { gsap, ScrollTrigger } from './clock';

const PAPER = { bg: '#F5F3EE', tx: '#0B0B0A', tx2: '#55534E', rule: '#D9D5CC' };
const NIGHT = { bg: '#0A0B0D', tx: '#F2EFE8', tx2: '#A3A09A', rule: '#24272D' };
const KEYS = ['bg', 'tx', 'tx2', 'rule'] as const;
const mix = KEYS.map((k) => gsap.utils.interpolate(PAPER[k], NIGHT[k]));

interface Boundary {
  st: ScrollTrigger;
  toNight: boolean;
}

let lastT = -1;
function write(t: number): void {
  const r = Math.round(t * 1000) / 1000;
  if (r === lastT) return;
  lastT = r;
  const s = document.documentElement.style;
  KEYS.forEach((k, i) => s.setProperty(`--${k}`, mix[i]?.(r) ?? ''));
  s.setProperty('--night-t', String(r));
  document.querySelector('[data-nav]')?.classList.toggle('night', r > 0.5);
}

/** Surfaces in document order: main's sections and the footer. */
function surfaces(): HTMLElement[] {
  const main = document.querySelector('main');
  const list = main
    ? [
        ...main.querySelectorAll<HTMLElement>(
          ':scope > section, :scope > .sec, :scope > div > .sec',
        ),
      ]
    : [];
  const footer = document.querySelector<HTMLElement>('footer');
  if (footer) list.push(footer);
  return list;
}

export function initNightScrub(): void {
  const els = surfaces();
  if (els.length < 2) return;
  const isNight = (el: HTMLElement) => el.classList.contains('nt');
  const bounds: Boundary[] = [];
  for (let i = 1; i < els.length; i++) {
    const prev = els[i - 1];
    const cur = els[i];
    if (!prev || !cur || isNight(prev) === isNight(cur)) continue;
    if (isNight(cur)) {
      bounds.push({
        toNight: true,
        st: ScrollTrigger.create({ trigger: cur, start: 'top 70%', end: 'top 30%' }),
      });
    } else {
      bounds.push({
        toNight: false,
        st: ScrollTrigger.create({ trigger: prev, start: 'bottom 70%', end: 'bottom 30%' }),
      });
    }
  }
  const startNight = els[0] ? isNight(els[0]) : false;
  const compute = () => {
    const y = window.scrollY;
    let t = startNight ? 1 : 0;
    for (const b of bounds) {
      if (y < b.st.start) break;
      if (y >= b.st.end) t = b.toNight ? 1 : 0;
      else {
        const p = (y - b.st.start) / Math.max(1, b.st.end - b.st.start);
        t = b.toNight ? p : 1 - p;
      }
    }
    write(t);
  };
  // Only surfaces within a viewport of the screen hand their colours to the scrub (`.sc-live`).
  // Off-screen ones keep their own solid, self-consistent colours, so the static page state is
  // always truthful (for audits too) and the switch happens where nobody can see it (D-039).
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('sc-live', e.isIntersecting)),
    { rootMargin: '100% 0px 100% 0px' },
  );
  els.forEach((el) => io.observe(el));
  document.documentElement.classList.add('scrub');
  compute();
  ScrollTrigger.addEventListener('refresh', compute);
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: compute });
}
