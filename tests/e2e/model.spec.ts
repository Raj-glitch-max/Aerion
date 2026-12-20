import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { buildModel, iso } from '../../src/lib/three/model';

// §9.1: the port must reproduce the design's neighbourhood exactly (home.json MODEL is the
// design's own output, kept for reference).
const MODEL = JSON.parse(readFileSync('content/home.json', 'utf8')).MODEL as {
  blocks: { top: string; rt: string; lf: string; cx: string | number; cy: string | number }[];
  shadows: string[];
  aos: string[];
  plots: string[];
  ground: string;
  road1: string;
  road2: string;
  beacons: { x: string; y: string; ty: string; sx: string; sy: string }[];
  labels: { text: string; left: string; top: string }[];
  pin: { x: string; y: string; ty: string; sx: string; sy: string };
};

test.describe('model.ts (§9.1)', () => {
  test.skip(() => test.info().project.name !== 'desktop', 'pure function, run once');
  const m = buildModel();
  const v = iso(m);

  test('grid, roads, logo plan and counts', () => {
    expect(m.cells.length).toBe(MODEL.blocks.length);
    expect(m.cells.filter((c) => c.kind === 'logo').map((c) => [c.i, c.j])).toEqual([
      [6, 3],
      [8, 5],
    ]);
    expect(m.cells.some((c) => c.j === 4 || c.i === 7)).toBe(false);
    expect(m.beacons).toHaveLength(6);
    expect(m.beacons[0]).toMatchObject({ kind: 'logo', i: 8, j: 5 });
  });

  test('iso projection matches the design output exactly', () => {
    expect(v.ground).toBe(MODEL.ground);
    expect(v.road1).toBe(MODEL.road1);
    expect(v.road2).toBe(MODEL.road2);
    expect(v.shadows).toEqual(MODEL.shadows);
    expect(v.aos).toEqual(MODEL.aos);
    expect(v.plots).toEqual(MODEL.plots);
    v.items.forEach((it, k) => {
      const d = MODEL.blocks[k];
      if (!d) throw new Error(`missing design block ${k}`);
      if (it.kind === 'tree') expect([it.cx.toFixed(1), it.cy.toFixed(1)]).toEqual([d.cx, d.cy]);
      else expect([it.iso.top, it.iso.rt, it.iso.lf]).toEqual([d.top, d.rt, d.lf]);
    });
    v.beacons.forEach((b, k) => {
      const d = MODEL.beacons[k];
      expect([b.x, b.y, b.ty, b.sx, b.sy].map((n) => n.toFixed(1))).toEqual([
        d?.x,
        d?.y,
        d?.ty,
        d?.sx,
        d?.sy,
      ]);
    });
    expect(v.labels.map((l) => [l.text, `${l.left.toFixed(1)}%`, `${l.top.toFixed(1)}%`])).toEqual(
      MODEL.labels.map((l) => [l.text, l.left, l.top]),
    );
    const p = v.pin;
    expect([p.x, p.y, p.ty, p.sx, p.sy].map((n) => n.toFixed(1))).toEqual([
      MODEL.pin.x,
      MODEL.pin.y,
      MODEL.pin.ty,
      MODEL.pin.sx,
      MODEL.pin.sy,
    ]);
  });
});
