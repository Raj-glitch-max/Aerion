/**
 * MP §6.4 pointer depth on the vertical heroes (browser frame 0.5, phone 1, glow 0.25 translation
 * only) and the WhatsApp hero phone. At most 6px and 2° at depth 1. Only for fine hover pointers
 * at ≥1024 with motion and without Save-Data, and only while the root is on screen. Mock text
 * moves with its frame as one object.
 */
import { gsap } from './clock';

type Layer = {
  el: HTMLElement;
  d: number;
  flat: boolean;
  x: gsap.QuickToFunc;
  y: gsap.QuickToFunc;
  rx?: gsap.QuickToFunc;
  ry?: gsap.QuickToFunc;
};

export function depth(root: HTMLElement): void {
  const layers: Layer[] = [...root.querySelectorAll<HTMLElement>('[data-depth]')].map((el) => {
    const q = (p: string) => gsap.quickTo(el, p, { duration: 0.6, ease: 'aOut' });
    const flat = el.hasAttribute('data-depth-flat');
    // the glow is centred with translate(-50%, -50%): keep that as GSAP percent offsets
    if (flat) gsap.set(el, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
    return {
      el,
      d: Number(el.dataset['depth']),
      flat,
      x: q('x'),
      y: q('y'),
      ...(flat ? {} : { rx: q('rotationX'), ry: q('rotationY') }),
    };
  });
  if (!layers.length) return;
  root.style.perspective = '1200px';
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  let release = 0;
  const move = (e: PointerEvent) => {
    const r = root.getBoundingClientRect();
    const nx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2);
    const ny = clamp(((e.clientY - r.top) / r.height - 0.5) * 2);
    for (const l of layers) {
      l.x(nx * 6 * l.d);
      l.y(ny * 6 * l.d);
      l.ry?.(nx * 2 * l.d);
      l.rx?.(-ny * 2 * l.d);
    }
  };
  const enter = () => {
    clearTimeout(release);
    layers.forEach((l) => (l.el.style.willChange = 'transform'));
  };
  const leave = () => {
    for (const l of layers) {
      l.x(0);
      l.y(0);
      l.rx?.(0);
      l.ry?.(0);
    }
    release = window.setTimeout(() => layers.forEach((l) => (l.el.style.willChange = '')), 800);
  };
  const io = new IntersectionObserver(([en]) => {
    if (en?.isIntersecting) {
      root.addEventListener('pointermove', move, { passive: true });
      root.addEventListener('pointerenter', enter);
      root.addEventListener('pointerleave', leave);
    } else {
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerenter', enter);
      root.removeEventListener('pointerleave', leave);
    }
  });
  io.observe(root);
}

export function initDepth(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-depth-root]');
  if (
    !roots.length ||
    document.documentElement.classList.contains('save-data') ||
    !matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)').matches
  )
    return;
  roots.forEach(depth);
}
