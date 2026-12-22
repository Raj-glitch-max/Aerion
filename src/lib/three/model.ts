/**
 * §9.1 One layout, two renderers. A pure port of the design's buildModel(): the same seeded
 * neighbourhood feeds the SVG maquettes (§10, build time) and the three.js hero (§9).
 * Calls to rnd() happen in exactly the design's order; changing it changes the layout.
 */
export const COLS = 12;
export const ROWS = 9;
/** SVG px per world unit vertically (heights are authored in px; world height = h / PX). */
export const PX = 34;
export const ROAD_ROW = 4;
export const ROAD_COL = 7;

export interface Block {
  kind: 'block' | 'logo';
  i: number;
  j: number;
  /** height in SVG px (world units = h / 34) */
  h: number;
  /** footprint origin (world x, z) and width */
  a: number;
  b: number;
  w: number;
}
export interface Tree {
  kind: 'tree';
  i: number;
  j: number;
}
export type Cell = Block | Tree;

export interface Plot {
  cx: number;
  cy: number;
  sx: number;
  sy: number;
}

export interface Model {
  /** every occupied cell, in the diagonal sweep order (painter's order for the iso view) */
  cells: Cell[];
  /** non-tree, non-logo blocks */
  buildings: Block[];
  /** beacon 1 on logo block (8,5), then buildings 15, 24, 33, 44, 55 */
  beacons: Block[];
  /** labels hang off beacons 1, 3 and 5 (indices 0, 2, 4) */
  labels: { text: string; beacon: number; side: 'left' | 'right' }[];
  /** the logo plan's two quarter-disc plots */
  plots: Plot[];
  /** the night pin building (§8.16) */
  pin: Block;
}

export const LABELS = [
  'CLINIC · FOUND ON MAPS',
  'COACHING · DEMO CLASS BOOKED',
  'PHYSIO · REMINDER SENT',
];

/** in the 3D view the labels stand on these beacons, where the camera sees them clear of each other */
export const LABELLED_3D = [0, 1, 5];

export function buildModel(): Model {
  let seed = 11;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const cells: Cell[] = [];
  const W = 0.76;
  const IN = 0.12;
  for (let s = 0; s < COLS + ROWS - 1; s++) {
    for (let i = 0; i < COLS; i++) {
      const j = s - i;
      if (j < 0 || j >= ROWS || j === ROAD_ROW || i === ROAD_COL) continue;
      if ((i === 6 && j === 5) || (i === 8 && j === 3)) continue; // quarter-disc plots
      if ((i === 6 && j === 3) || (i === 8 && j === 5)) {
        cells.push({ kind: 'logo', i, j, h: 40, a: i + 0.06, b: j + 0.06, w: 0.88 });
        continue;
      }
      const r = rnd();
      if (r < 0.13) {
        cells.push({ kind: 'tree', i, j });
        continue;
      }
      const h = 10 + Math.round(rnd() * 46) + (rnd() < 0.15 ? 30 : 0);
      cells.push({ kind: 'block', i, j, h, a: i + IN, b: j + IN, w: W });
    }
  }
  const buildings = cells.filter((c): c is Block => c.kind === 'block');
  const first = cells.find((c): c is Block => c.kind === 'logo' && c.i === 8);
  if (!first) throw new Error('model: logo block (8,5) missing');
  const pick = (n: number) => buildings[Math.min(n, buildings.length - 1)] as Block;
  const beacons = [first, ...[15, 24, 33, 44, 55].map(pick)];
  return {
    cells,
    buildings,
    beacons,
    labels: LABELS.map((text, n) => ({ text, beacon: n * 2, side: n === 0 ? 'left' : 'right' })),
    plots: [
      { cx: 8.94, cy: 3.06, sx: -1, sy: 1 },
      { cx: 6.06, cy: 5.94, sx: 1, sy: -1 },
    ],
    pin: pick(Math.floor(buildings.length / 2)),
  };
}

/* ---------- isometric SVG projection (§9.1) ---------- */
export const ISO = { S: 34, C: 0.866, OX: ROWS * 34 * 0.866 + 24, OY: 170, W: 666, H: 540 };
type Pt = [number, number];
export const P = (i: number, j: number, z: number): Pt => [
  (i - j) * ISO.S * ISO.C + ISO.OX,
  (i + j) * ISO.S * 0.5 - z + ISO.OY,
];
export const pts = (a: Pt[]): string =>
  a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

export interface IsoBlock {
  block: Block;
  top: string;
  rt: string;
  lf: string;
}
export interface IsoBeacon {
  x: number;
  y: number;
  /** stem top */
  ty: number;
  /** head square origin */
  sx: number;
  sy: number;
}
export interface Iso {
  ground: string;
  road1: string;
  road2: string;
  /** in paint order; trees carry a centre */
  items: ({ kind: 'block'; iso: IsoBlock } | { kind: 'tree'; cx: number; cy: number })[];
  shadows: string[];
  aos: string[];
  plots: string[];
  beacons: IsoBeacon[];
  labels: { text: string; left: number; top: number; side: 'left' | 'right'; beacon: number }[];
  pin: IsoBeacon & { block: Block };
}

const faces = (x: Block): IsoBlock => {
  const { a, b, w, h } = x;
  return {
    block: x,
    top: pts([P(a, b, h), P(a + w, b, h), P(a + w, b + w, h), P(a, b + w, h)]),
    rt: pts([P(a + w, b, h), P(a + w, b + w, h), P(a + w, b + w, 0), P(a + w, b, 0)]),
    lf: pts([P(a, b + w, h), P(a + w, b + w, h), P(a + w, b + w, 0), P(a, b + w, 0)]),
  };
};

const beaconAt = (x: Block, stem = 52, head = 10): IsoBeacon => {
  const c = P(x.a + x.w / 2, x.b + x.w / 2, x.h);
  return { x: c[0], y: c[1], ty: c[1] - stem, sx: c[0] - head / 2, sy: c[1] - stem - head };
};

export function iso(m: Model = buildModel()): Iso {
  const items: Iso['items'] = m.cells.map((c) => {
    if (c.kind === 'tree') {
      const p = P(c.i + 0.5, c.j + 0.5, 6);
      return { kind: 'tree' as const, cx: p[0], cy: p[1] };
    }
    return { kind: 'block' as const, iso: faces(c) };
  });
  const shadows: string[] = [];
  const aos: string[] = [];
  for (const c of m.cells) {
    if (c.kind === 'tree') continue;
    const tx = (c.h / 34) * 1.5;
    const ty = (c.h / 34) * 0.3;
    const { a, b, w } = c;
    const e = 0.05;
    shadows.push(
      pts([
        P(a, b, 0),
        P(a + w, b, 0),
        P(a + w + tx, b + ty, 0),
        P(a + w + tx, b + w + ty, 0),
        P(a + tx, b + w + ty, 0),
        P(a, b + w, 0),
      ]),
    );
    aos.push(
      pts([
        P(a - e, b - e, 0),
        P(a + w + e, b - e, 0),
        P(a + w + e, b + w + e, 0),
        P(a - e, b + w + e, 0),
      ]),
    );
  }
  const arc = ({ cx, cy, sx, sy }: Plot) => {
    const p: Pt[] = [P(cx, cy, 1)];
    for (let k = 0; k <= 12; k++) {
      const t = ((k / 12) * Math.PI) / 2;
      p.push(P(cx + sx * 0.88 * Math.cos(t), cy + sy * 0.88 * Math.sin(t), 1));
    }
    return pts(p);
  };
  const beacons = m.beacons.map((x) => beaconAt(x));
  const labels = m.labels.map((l) => {
    const bc = beacons[l.beacon] as IsoBeacon;
    const px = ((bc.sx + 5) / ISO.W) * 100;
    return {
      text: l.text,
      side: l.side,
      beacon: l.beacon,
      left: l.side === 'left' ? px - 1.8 : Math.min(px + 1.8, 62),
      top: ((bc.sy - 6) / ISO.H) * 100,
    };
  });
  return {
    ground: pts([P(0, 0, 0), P(COLS, 0, 0), P(COLS, ROWS, 0), P(0, ROWS, 0)]),
    road1: pts([
      P(0, ROAD_ROW, 0),
      P(COLS, ROAD_ROW, 0),
      P(COLS, ROAD_ROW + 1, 0),
      P(0, ROAD_ROW + 1, 0),
    ]),
    road2: pts([
      P(ROAD_COL, 0, 0),
      P(ROAD_COL + 1, 0, 0),
      P(ROAD_COL + 1, ROWS, 0),
      P(ROAD_COL, ROWS, 0),
    ]),
    items,
    shadows,
    aos,
    plots: m.plots.map(arc),
    beacons,
    labels,
    pin: { ...beaconAt(m.pin, 70, 14), block: m.pin },
  };
}

/** Deterministic seeded random for build-time decoration (night windows, §10.2). */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}
