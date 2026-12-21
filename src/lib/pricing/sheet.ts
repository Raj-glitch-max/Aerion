/**
 * MP §5.4 drag for the ≤900px quote sheet. The bar is the handle (touch-action: none on it only).
 * While dragging, the sheet follows the finger 1:1 between open (0) and closed (the body's
 * height) and resists past either end (rubber, dim 96). On release, velocity over the last 80ms
 * decides (±0.4 px/ms), else the nearer state at the 45% line. `aria-expanded` flips on release,
 * then the sheet settles in 400ms (aOut), never past its target. Reduced motion snaps.
 * The tap toggle in configurator.ts still works; a drag swallows the click that follows it.
 */
import { clampRubber } from './rubber';
import { reduced, EASE_OUT } from '../ui/motion-lite';

export function initSheet(
  sum: HTMLElement,
  bar: HTMLButtonElement,
  body: HTMLElement,
  setOpen: (open: boolean) => void,
): void {
  let startY = 0;
  let base = 0; // translate at drag start
  let range = 0; // closed translate = body height
  let dragging = false;
  let moved = false;
  let samples: { y: number; t: number }[] = [];
  let y = 0;

  const isOpen = () => bar.getAttribute('aria-expanded') === 'true';
  const place = (v: number) => {
    y = v;
    sum.style.transform = `translateY(${v}px)`;
  };

  bar.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    startY = e.clientY;
    dragging = true;
    moved = false;
    samples = [{ y: e.clientY, t: e.timeStamp }];
  });
  bar.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    if (!moved) {
      if (Math.abs(dy) < 6) return;
      moved = true;
      bar.setPointerCapture(e.pointerId);
      sum.getAnimations().forEach((a) => a.cancel());
      // from closed, show the body now and hold it down out of view
      if (!isOpen()) sum.classList.add('is-open');
      range = body.offsetHeight;
      base = isOpen() ? 0 : range;
    }
    samples.push({ y: e.clientY, t: e.timeStamp });
    samples = samples.filter((s) => e.timeStamp - s.t <= 80);
    place(clampRubber(base + dy, 0, range, 96));
  });
  const end = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (!moved) return;
    if (bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId);
    const first = samples[0] ?? { y: e.clientY, t: e.timeStamp - 1 };
    const v = (e.clientY - first.y) / Math.max(1, e.timeStamp - first.t);
    const open = v < -0.4 ? true : v > 0.4 ? false : y < range * 0.45;
    setOpen(open); // state commits first (§4.13)
    if (!open) sum.classList.add('is-open'); // keep the body shown until it has slid away
    const to = open ? 0 : range;
    const done = () => {
      sum.style.transform = '';
      if (!open) sum.classList.remove('is-open');
    };
    if (reduced() || typeof sum.animate !== 'function') return done();
    const a = sum.animate(
      [{ transform: `translateY(${y}px)` }, { transform: `translateY(${to}px)` }],
      {
        duration: 400,
        easing: EASE_OUT,
      },
    );
    place(to);
    void a.finished.then(done, done);
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  // a drag is not a tap
  bar.addEventListener(
    'click',
    (e) => {
      if (moved) {
        e.stopImmediatePropagation();
        e.preventDefault();
        moved = false;
      }
    },
    true,
  );
}
