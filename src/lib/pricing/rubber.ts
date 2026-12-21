/** MP §5.4: resistance past an edge. Follows 1:1 inside [min, max], then eases off toward ±dim. */
export const rubber = (over: number, dim: number, c = 0.55): number =>
  Math.sign(over) * (1 - 1 / ((Math.abs(over) * c) / dim + 1)) * dim;

export const clampRubber = (v: number, min: number, max: number, dim: number): number =>
  v < min ? min + rubber(v - min, dim) : v > max ? max + rubber(v - max, dim) : v;
