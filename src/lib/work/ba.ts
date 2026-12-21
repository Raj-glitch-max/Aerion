/**
 * MP §6.2 before/after slider. `--p` is the share showing "before" (0–100). Keys: ← → ±2
 * (Shift ±10), PageUp/PageDown ±10, Home 0, End 100. Pointer drag with capture, updated in a rAF.
 * With motion it waits at 96; the first time it is 60% visible it nudges to 100 (100ms), then
 * sweeps 100 → 50 over 900ms; any key or pointer input cancels it at that frame. Reduced motion: no sweep.
 */
/** The site's aInOut curve, cubic-bezier(.65,0,.35,1), solved for y at time x (Newton). */
function aInOut(x: number): number {
  const [x1, y1, x2, y2] = [0.65, 0, 0.35, 1];
  const bz = (t: number, a: number, b: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let t = x;
  for (let k = 0; k < 6; k++) {
    const d = 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t || 1e-6;
    t = Math.max(0, Math.min(1, t - (bz(t, x1, x2) - x) / d));
  }
  return bz(t, y1, y2);
}

export function initBeforeAfter(root: HTMLElement): void {
  const handle = root.querySelector<HTMLElement>('[data-ba-handle]');
  if (!handle || root.dataset['ready']) return;
  root.dataset['ready'] = '1';
  const template = handle.dataset['text'] ?? '{before}';
  let value = 50;
  let raf = 0;
  let intro = 0;

  const set = (v: number) => {
    value = Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
    const r = Math.round(value);
    root.style.setProperty('--p', String(value));
    handle.setAttribute('aria-valuenow', String(r));
    handle.setAttribute(
      'aria-valuetext',
      template.replace('{before}', String(r)).replace('{after}', String(100 - r)),
    );
  };
  const cancelIntro = () => {
    cancelAnimationFrame(intro);
    intro = 0;
    root.classList.remove('is-dragging');
  };

  handle.addEventListener('keydown', (e) => {
    const big = e.shiftKey ? 10 : 2;
    const to: Record<string, number> = {
      ArrowRight: value + big,
      ArrowUp: value + big,
      ArrowLeft: value - big,
      ArrowDown: value - big,
      PageUp: value + 10,
      PageDown: value - 10,
      Home: 0,
      End: 100,
    };
    const next = to[e.key];
    if (next === undefined) return;
    e.preventDefault();
    cancelIntro();
    set(next);
  });

  const fromPointer = (x: number) => {
    const r = root.getBoundingClientRect();
    return ((x - r.left) / r.width) * 100;
  };
  let lastX = 0;
  const onMove = (e: PointerEvent) => {
    lastX = e.clientX;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      set(fromPointer(lastX));
    });
  };
  const onUp = (e: PointerEvent) => {
    handle.releasePointerCapture(e.pointerId);
    root.classList.remove('is-dragging');
    handle.removeEventListener('pointermove', onMove);
  };
  handle.addEventListener('pointerdown', (e) => {
    cancelIntro();
    e.preventDefault();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(e.pointerId);
    root.classList.add('is-dragging');
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp, { once: true });
    handle.addEventListener('pointercancel', onUp, { once: true });
  });
  // a press on the frame itself jumps the divider there
  root.addEventListener('pointerdown', (e) => {
    if (handle.contains(e.target as Node)) return;
    cancelIntro();
    set(fromPointer(e.clientX));
  });

  const reduced = !document.documentElement.classList.contains('motion');
  if (reduced || !('IntersectionObserver' in window)) return;
  // Waiting off screen at 96: the anticipation moves away from where the sweep goes (96 → 100,
  // 100ms), then the sweep runs 100 → 50 (900ms, aInOut).
  set(96);
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((en) => en.isIntersecting)) return;
      io.disconnect();
      if (value !== 96) return;
      root.classList.add('is-dragging'); // per-frame values, no CSS transition
      const t0 = performance.now();
      const step = (now: number) => {
        const t = now - t0;
        if (t < 100) set(96 + 4 * aInOut(t / 100));
        else if (t < 1000) set(100 - 50 * aInOut((t - 100) / 900));
        else {
          set(50);
          cancelIntro();
          return;
        }
        intro = requestAnimationFrame(step);
      };
      intro = requestAnimationFrame(step);
    },
    { threshold: 0.6 },
  );
  io.observe(root);
}
