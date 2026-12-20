/**
 * §8.6 Hairlines draw. The section index rule is a real `<i class="idx-rule">` (GSAP can't tween
 * pseudo-elements). Compartment grids (`.cols`) draw their internal rules at ≥1024px only:
 * horizontals first (row by row), then verticals; on mobile they stay plain borders.
 */
import { gsap } from './clock';

const DESKTOP = '(min-width: 1024px)';

/** Build positioned rule segments over a `.cols` grid and return a timeline that draws them. */
export function colsDraw(cols: HTMLElement): gsap.core.Timeline | null {
  if (!matchMedia(DESKTOP).matches) return null;
  const kids = [...cols.children].filter(
    (c): c is HTMLElement => c instanceof HTMLElement && c.offsetParent !== null,
  );
  if (kids.length === 0) return null;
  const box = cols.getBoundingClientRect();
  const layer = document.createElement('span');
  layer.className = 'cr-layer';
  layer.setAttribute('aria-hidden', 'true');
  const rows = new Map<number, HTMLElement[]>();
  const verts: HTMLElement[] = [];
  const seg = (cls: string, x: number, y: number, w: number, h: number) => {
    const i = document.createElement('i');
    i.className = `cr ${cls}`;
    Object.assign(i.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    layer.append(i);
    return i;
  };
  const addRow = (y: number, el: HTMLElement) => {
    const k = Math.round(y);
    rows.set(k, [...(rows.get(k) ?? []), el]);
  };
  // outer top and left edges
  addRow(-1, seg('cr-h', -1, -1, box.width, 1));
  verts.push(seg('cr-v', -1, -1, 1, box.height));
  for (const k of kids) {
    const r = k.getBoundingClientRect();
    const x = r.left - box.left - 1;
    const y = r.top - box.top - 1;
    addRow(y + r.height, seg('cr-h', x, y + r.height, r.width, 1));
    verts.push(seg('cr-v', x + r.width, y, 1, r.height));
  }
  cols.append(layer);
  cols.classList.add('cols-drawing');
  const hs = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, els]) => els);
  gsap.set(hs.flat(), { scaleX: 0, transformOrigin: 'left center' });
  gsap.set(verts, { scaleY: 0, transformOrigin: 'center top' });
  const tl = gsap.timeline({
    onComplete: () => {
      cols.classList.remove('cols-drawing');
      layer.remove();
    },
  });
  hs.forEach((els, i) => tl.to(els, { scaleX: 1, duration: 0.7, ease: 'aOut' }, i * 0.06));
  tl.to(verts, { scaleY: 1, duration: 0.7, ease: 'aOut' }, (hs.length - 1) * 0.06 + 0.12);
  return tl;
}
