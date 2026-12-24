/**
 * §9.9–§9.11, §8.12 Hero controller. Decides the renderer (capability.ts); in live mode it
 * fetches three.js only after `load` + idle, mounts the maquette over the poster, crossfades
 * it in when the first frame exists, runs the beacon intro if that happened within 1200ms of
 * load, and renders on demand (tilt scrub, pointer parallax, intro, and the scene's own slow
 * movement, heroLife.ts). Out of view or hidden tab: no ticker. pagehide: everything disposed.
 * Context lost: canvas fades out, poster stays.
 */
import { gsap, ScrollTrigger } from './clock';
import { heroLife } from './heroLife';
import { heroMode } from '../three/capability';
import type { Maquette } from '../three/maquette';

declare global {
  interface Window {
    /** what the tests read; `life` also lets them put the scene at any moment */
    __hero?: {
      mode: string;
      frames: number;
      stats?: () => { calls: number; triangles: number };
      life?: { v: number };
    };
  }
}

/** the drawing's and the still picture's beacons have all risen by then (maquette.css) */
const CSS_INTRO = 4.2;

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
  if (mode === 'live') void mount(host, box);
  else still(host);
}

/** calls back whenever the hero comes into view or leaves it; a hidden tab counts as out of view */
function watch(host: HTMLElement, cb: (seen: boolean) => void): () => void {
  let inView = true;
  const tell = () => cb(inView && !document.hidden);
  const io = new IntersectionObserver(([e]) => {
    inView = !!e?.isIntersecting;
    tell();
  });
  io.observe(host);
  document.addEventListener('visibilitychange', tell);
  return () => {
    io.disconnect();
    document.removeEventListener('visibilitychange', tell);
  };
}

/** phones and tablets: a drawing or a still picture whose beacons light up in turn */
function still(host: HTMLElement): void {
  const life = heroLife(host);
  watch(host, life.see);
  gsap.delayedCall(CSS_INTRO, life.begin);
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
  if (stats) Object.assign(stats, { stats: maq.stats, life: maq.life });

  // from here the labels follow the projected beacon heads
  box.classList.add('is-live');

  // the scene's own movement: it eases in, and stops within 300ms when paused
  const pace = { v: 0 };
  const life = heroLife(host, {
    light: (k) => {
      const b = maq.beacons[maq.labelled[k] ?? 0];
      if (b)
        gsap.to(b, {
          head: 1.4,
          duration: 0.3,
          ease: 'aInOut',
          yoyo: true,
          repeat: 1,
          onUpdate: maq.requestRender,
        });
    },
    run: (on) => gsap.to(pace, { v: on ? 1 : 0, duration: on ? 1.2 : 0.3 }),
  });

  let running = false;
  let lost = false;
  const tick = (_t: number, dtMs: number) => {
    const dt = Math.min(dtMs / 1000, 0.1);
    maq.life.v += dt * pace.v;
    if (maq.frame(dt)) {
      if (stats) stats.frames++;
      place();
    }
  };
  const place = () => {
    maq.labelPoints().forEach((p, k) => {
      const el = labels[k];
      if (el) el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    });
  };
  const start = () => {
    if (running || lost) return;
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
    tl = gsap.timeline({ delay: 0.4, onUpdate: maq.requestRender, onComplete: life.begin });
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
      const label = labels[maq.labelled.indexOf(n)];
      if (label) tl?.call(() => label.classList.remove('is-wait'), [], at + 0.9);
    });
  } else gsap.delayedCall(0.6, life.begin);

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
  const unwatch = watch(host, (seen) => {
    life.see(seen);
    if (seen) start();
    else stop();
  });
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
    lost = true;
    if (poster) poster.style.visibility = '';
    // the labels go back to their places on the picture (without entering again), where the
    // beacons keep lighting up
    box.classList.remove('is-live');
    labels.forEach((l) => Object.assign(l.style, { transform: '', animation: 'none' }));
    gsap.to(canvas, { opacity: 0, duration: 0.3, ease: 'aInOut' });
  });
  addEventListener(
    'pagehide',
    () => {
      stop();
      life.stop();
      tl?.kill();
      tiltTween.scrollTrigger?.kill();
      tiltTween.kill();
      unwatch();
      removeEventListener('resize', onResize);
      hero.removeEventListener('pointermove', onMove);
      maq.dispose();
    },
    { once: true },
  );
  start();
}
