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

/*
 * Where the colours are written (D-109). A custom property set on <html> is inherited by every
 * element, so each scrub frame restyled the whole document (~2,200 elements, 50ms at 4× CPU).
 * The colours now go only onto the surfaces near the viewport (`.sc-live`, at most a few
 * sections), the body background is written directly (not inherited), and the grain's opacity
 * lives in one constructed rule that matches body::before alone. `t` is exposed as
 * `html[data-night-t]` for tests; no selector reads it.
 */
const live = new Set<HTMLElement>();
let colours: string[] = [];
let lastT = -1;
let grain: CSSStyleRule | null = null;

function paint(el: HTMLElement): void {
  KEYS.forEach((k, i) => el.style.setProperty(`--${k}`, colours[i] ?? ''));
}
function unpaint(el: HTMLElement): void {
  KEYS.forEach((k) => el.style.removeProperty(`--${k}`));
}

function write(t: number): void {
  const r = Math.round(t * 1000) / 1000;
  if (r === lastT) return;
  lastT = r;
  colours = mix.map((m) => m(r));
  live.forEach(paint);
  document.body.style.backgroundColor = colours[0] ?? '';
  if (grain) grain.style.opacity = String(1 - r);
  document.documentElement.dataset['nightT'] = String(r);
  document.querySelector('[data-nav]')?.classList.toggle('night', r > 0.5);
}

function grainRule(): CSSStyleRule | null {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('html.scrub body::before{opacity:1}');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return (sheet.cssRules[0] as CSSStyleRule | undefined) ?? null;
  } catch {
    return null;
  }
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
    (entries) =>
      entries.forEach((e) => {
        const el = e.target as HTMLElement;
        el.classList.toggle('sc-live', e.isIntersecting);
        if (e.isIntersecting) {
          live.add(el);
          paint(el);
        } else {
          live.delete(el);
          unpaint(el);
        }
      }),
    { rootMargin: '100% 0px 100% 0px' },
  );
  els.forEach((el) => io.observe(el));
  grain = grainRule();
  document.documentElement.classList.add('scrub');
  compute();
  ScrollTrigger.addEventListener('refresh', compute);
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: compute });
}
