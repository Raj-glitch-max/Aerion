/**
 * §9.6 Contact shadows without post-processing: every block footprint (expanded 0.05) is drawn
 * black at alpha .35 on a 1024 × 768 canvas (12 × 9 cells), blurred, and used as the ground's
 * aoMap. Costs nothing per frame. The bottom-right texel is kept white for meshes that should
 * get no AO (trees point their UVs at it).
 */
import { CanvasTexture } from 'three';
import { COLS, ROWS, type Block } from './model';

export const AO_W = 1024;
export const AO_H = 768;
/** UV of the white texel (bottom-right of the canvas). */
export const AO_CLEAR_UV: [number, number] = [1 - 1 / AO_W, 1 / AO_H];

export function aoTexture(blocks: Block[]): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = AO_W;
  c.height = AO_H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('aoTexture: no 2d context');
  const sx = AO_W / COLS;
  const sy = AO_H / ROWS;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, AO_W, AO_H);
  const draw = () => {
    ctx.fillStyle = 'rgba(11,11,10,0.35)'; // --ink at .35
    for (const b of blocks) {
      const e = 0.05;
      ctx.fillRect((b.a - e) * sx, (b.b - e) * sy, (b.w + 2 * e) * sx, (b.w + 2 * e) * sy);
    }
  };
  ctx.filter = 'blur(10px)';
  draw();
  ctx.filter = 'none';
  // a second, sharper pass keeps the contact crisp at the base (§20.2 item 4)
  ctx.globalAlpha = 0.5;
  draw();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  ctx.fillRect(AO_W - 2, AO_H - 2, 2, 2);
  const tex = new CanvasTexture(c);
  tex.channel = 0;
  return tex;
}
