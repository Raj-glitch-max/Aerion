/**
 * §9.9–§9.11, §8.12 Hero controller. Decides the renderer (capability.ts); in live mode it
 * fetches three.js only after `load` + idle, mounts the maquette over the poster, crossfades
 * it in when the first frame exists, runs the beacon intro if that happened within 1200ms of
 * load, and renders on demand (tilt scrub, pointer parallax, intro). Out of view or hidden tab:
 * no ticker. pagehide: everything disposed. Context lost: canvas fades out, poster stays.
 */
import { gsap, ScrollTrigger } from './clock';
import { heroMode } from '../three/capability';
import type { Maquette } from '../three/maquette';

declare global {
  interface Window {
    __hero?: { mode: string; frames: number; stats?: () => { calls: number; triangles: number } };
  }
}

const loaded = () =>
  new Promise<void>((r) =>
    document.readyState === 'complete' ? r() : addEventListener('load', () => r(), { once: true }),
  );
const idle = () =>
  new Promise<void>((r) =>
    'requestIdleCallback' in window
      ? requestIdleCallback(() => r(), { timeout: 1500 })
      : setTimeout(r, 200),
  );

export function initHero(): void {
  const host = document.querySelector<HTMLElement>('[data-hero-host]');
  const box = host?.querySelector<HTMLElement>('[data-maq]');
  if (!host || !box) return;
  const mode = heroMode();
  window.__hero = { mode, frames: 0 };
  box.dataset['mode'] = mode;
  if (mode !== 'live') return;
  void mount(host, box);
}

async function mount(host: HTMLElement, box: HTMLElement): Promise<void> {
  await loaded();
  const loadAt = performance.now();
  await idle();
  const { createMaquette } = await import('../three/maquette');
  const hero = host.closest<HTMLElement>('.sec') ?? host;
  const labels = [...box.querySelectorAll<HTMLElement>('.maq-label')];
  const poster = box.querySelector<HTMLElement>('.maq-poster');
  let maq: Maquette;
  try {
    maq = createMaquette({ host: box, labels: [] });
  } catch {
    return; // stays on the poster
  }
  const intro = performance.now() - loadAt <= 1200;
  if (intro) maq.beacons.forEach((b) => Object.assign(b, { stem: 0, head: 0, glow: 0 }));
  const canvas = maq.canvas;
  canvas.style.opacity = '0';
  box.appendChild(canvas);
  const stats = window.__hero;
  if (stats) stats.stats = maq.stats;

  // from here the labels follow the projected beacon heads
  box.classList.add('is-live');

  let running = false;
  const tick = (_t: number, dtMs: number) => {
    if (maq.frame(Math.min(dtMs / 1000, 0.1))) {
      if (stats) stats.frames++;
      place();
    }
  };
  const lp = () => maq.labelPoints();
  const place = () => {
    lp().forEach((p, k) => {
      const el = labels[k];
      if (!el) return;
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      // beacon 1 hangs left (§9.1); right-hand labels near the edge flip so none is cut off
      el.classList.toggle('is-left', k === 0 || p.x > box.clientWidth * 0.75);
    });
  };
  const start = () => {
    if (running) return;
    running = true;
    gsap.ticker.add(tick);
  };
  const stop = () => {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
  };

  // first frame, then crossfade (600ms, aInOut); the poster hides after the fade
  maq.requestRender();
  maq.frame(0);
  if (stats) stats.frames++;
  place();
  gsap.to(canvas, {
    opacity: 1,
    duration: 0.6,
    ease: 'aInOut',
    onComplete: () => {
      if (poster) poster.style.visibility = 'hidden';
    },
  });

  // beacon intro (§9.8): plain numbers, the loop applies them
  let tl: gsap.core.Timeline | null = null;
  if (intro) {
    labels.forEach((l) => l.classList.add('is-wait'));
    tl = gsap.timeline({ delay: 0.4, onUpdate: maq.requestRender });
    maq.beacons.forEach((s, n) => {
      const at = n * 0.35;
      tl?.to(s, { stem: 1, duration: 0.7, ease: 'aOut' }, at)
        .to(s, { head: 1, duration: 0.2, ease: 'aOut' }, at + 0.7)
        // MP §7.1: the first beacon is exaggerated (1.4); its ring is the glow swelling once
        .to(
          s,
          { head: n === 0 ? 1.4 : 1.25, duration: 0.3, ease: 'aInOut', yoyo: true, repeat: 1 },
          at + 0.9,
        )
        .to(s, { glow: 0.25, duration: 0.6, ease: 'aOut' }, at + 0.7);
      if (n === 0)
        tl?.to(s, { glow: 0.5, duration: 0.3, ease: 'aOut' }, at + 1.3).to(
          s,
          { glow: 0.25, duration: 0.6, ease: 'aInOut' },
          at + 1.6,
        );
      const label = labels[n / 2];
      if (n % 2 === 0 && label) tl?.call(() => label.classList.remove('is-wait'), [], at + 0.9);
    });
  }

  // tilt scrub (§9.3)
  const tiltTween = gsap.to(maq.tilt, {
    v: 1,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 1 },
  });

  // pointer parallax (fine pointers only; the maquette ignores it otherwise)
  const onMove = (e: PointerEvent) => {
    const r = hero.getBoundingClientRect();
    maq.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    maq.pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  };
  if (matchMedia('(pointer: fine)').matches) hero.addEventListener('pointermove', onMove);

  // lifecycle (§9.10)
  let inView = true;
  const io = new IntersectionObserver(([e]) => {
    inView = !!e?.isIntersecting;
    if (inView && !document.hidden) start();
    else stop();
  });
  io.observe(hero);
  const onVis = () => (document.hidden || !inView ? stop() : start());
  document.addEventListener('visibilitychange', onVis);
  let rt = 0;
  const onResize = () => {
    clearTimeout(rt);
    rt = window.setTimeout(() => {
      maq.resize();
      maq.requestRender();
      ScrollTrigger.refresh();
    }, 150);
  };
  addEventListener('resize', onResize);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stop();
    if (poster) poster.style.visibility = '';
    box.classList.remove('is-live');
    gsap.to(canvas, { opacity: 0, duration: 0.3, ease: 'aInOut' });
  });
  addEventListener(
    'pagehide',
    () => {
      stop();
      tl?.kill();
      tiltTween.scrollTrigger?.kill();
      tiltTween.kill();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      removeEventListener('resize', onResize);
      hero.removeEventListener('pointermove', onMove);
      maq.dispose();
    },
    { once: true },
  );
  start();
}
