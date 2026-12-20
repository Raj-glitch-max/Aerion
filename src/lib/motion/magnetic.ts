/**
 * §7.5 Magnetic primary buttons: fine pointer only, never inside forms, never under reduced
 * motion (this module only loads with motion). Within the bounds plus 24px, `translate`
 * follows the pointer offset × 0.25, capped at ±6px; on leave it returns over 500ms.
 */
import { gsap } from './clock';

const MARGIN = 24;
const CAP = 6;

export function initMagnetic(): void {
  if (!matchMedia('(pointer: fine)').matches) return;
  const items = [...document.querySelectorAll<HTMLElement>('[data-magnetic]')]
    .filter((el) => !el.closest('form'))
    .map((el) => {
      const pos = { x: 0, y: 0 };
      const apply = () => (el.style.translate = `${pos.x}px ${pos.y}px`);
      return {
        el,
        pos,
        active: false,
        qx: gsap.quickTo(pos, 'x', { duration: 0.4, ease: 'aOut', onUpdate: apply }),
        qy: gsap.quickTo(pos, 'y', { duration: 0.4, ease: 'aOut', onUpdate: apply }),
        leave: () => gsap.to(pos, { x: 0, y: 0, duration: 0.5, ease: 'aOut', onUpdate: apply }),
      };
    });
  if (!items.length) return;
  let frame = 0;
  let px = 0;
  let py = 0;
  const tick = () => {
    frame = 0;
    for (const it of items) {
      const r = it.el.getBoundingClientRect();
      const inside =
        px >= r.left - MARGIN &&
        px <= r.right + MARGIN &&
        py >= r.top - MARGIN &&
        py <= r.bottom + MARGIN;
      if (inside) {
        it.active = true;
        const clamp = gsap.utils.clamp(-CAP, CAP);
        it.qx(clamp((px - (r.left + r.width / 2)) * 0.25));
        it.qy(clamp((py - (r.top + r.height / 2)) * 0.25));
      } else if (it.active) {
        it.active = false;
        it.leave();
      }
    }
  };
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(tick);
    },
    { passive: true },
  );
}
