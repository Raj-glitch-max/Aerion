/**
 * MP §4.6, §4.11, §5.1, §5.3: small motion helpers with no GSAP dependency (WAAPI), so any island
 * can import them without pulling in the motion bundle.
 */
import { EASE_INOUT, EASE_OUT } from './tokens';

const motionOn = (): boolean => document.documentElement.classList.contains('motion');
const last = new WeakMap<HTMLElement, number>();

export interface PulseOpts {
  scale?: number;
  inset?: number;
  duration?: number;
  opacity?: number;
}

/**
 * Pulse to confirm (§5.1): one ring from the control that was used. Commit actions only
 * (content/polish.json → PULSE.calls). Plays once; a second call within its duration is ignored.
 * Reduced motion: a still outline for 1.5s.
 */
export function pulse(host: HTMLElement, o: PulseOpts = {}): void {
  const { scale = 1.35, inset = -2, duration = 600, opacity = 0.55 } = o;
  const now = performance.now();
  if (now - (last.get(host) ?? -Infinity) < duration) return;
  last.set(host, now);
  if (!motionOn()) {
    host.classList.add('pulse-static');
    window.setTimeout(() => host.classList.remove('pulse-static'), 1500);
    return;
  }
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const ring = document.createElement('span');
  ring.className = 'pulse-ring';
  ring.setAttribute('aria-hidden', 'true');
  ring.dataset['pulse'] = '';
  ring.style.inset = `${String(inset)}px`;
  host.append(ring);
  ring
    .animate(
      [
        { transform: 'scale(1)', opacity },
        { transform: `scale(${String(scale)})`, opacity: 0 },
      ],
      { duration, easing: EASE_OUT },
    )
    .finished.catch(() => undefined)
    .finally(() => ring.remove());
}

/** §4.6: the stagger step in ms for n items, so no stagger lasts more than 400ms */
export const stagger = (n: number): number => (n <= 1 ? 0 : Math.min(60, 400 / (n - 1)));

/**
 * §4.11 arcs without MotionPath: the dominant axis travels on aInOut, the other on aOut, composited
 * as two transform animations, so the path bows gently.
 */
export function arc(
  el: Element,
  from: { x: number; y: number },
  to: { x: number; y: number },
  d = 280,
): Promise<void> {
  const domX = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
  const tx = (v: number) => `translateX(${String(v)}px)`;
  const ty = (v: number) => `translateY(${String(v)}px)`;
  const a = el.animate([{ transform: tx(from.x) }, { transform: tx(to.x) }], {
    duration: d,
    easing: domX ? EASE_INOUT : EASE_OUT,
    composite: 'add',
  });
  const b = el.animate([{ transform: ty(from.y) }, { transform: ty(to.y) }], {
    duration: d,
    easing: domX ? EASE_OUT : EASE_INOUT,
    composite: 'add',
  });
  return Promise.all([a.finished, b.finished]).then(
    () => undefined,
    () => undefined,
  );
}

/**
 * §5.3 IconSwap: `.iswap` holds two icons; `on` decides which one shows. Optionally returns to the
 * first after `hold` ms (copy → check holds 1.6s).
 */
export function iconSwap(box: Element, on: 0 | 1, hold = 0): void {
  const [a, b] = Array.from(box.querySelectorAll(':scope > svg'));
  a?.classList.toggle('is-on', on === 0);
  b?.classList.toggle('is-on', on === 1);
  if (hold && on === 1) {
    const t = Number((box as HTMLElement).dataset['t'] ?? 0);
    clearTimeout(t);
    (box as HTMLElement).dataset['t'] = String(window.setTimeout(() => iconSwap(box, 0), hold));
  }
}
