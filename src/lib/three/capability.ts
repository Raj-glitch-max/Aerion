/** §9.11 Which hero renderer this device gets. Kept tiny: it runs before three.js is fetched. */
export type HeroMode = 'live' | 'poster' | 'svg';

export function heroMode(): HeroMode {
  const w = innerWidth;
  if (w < 768) return 'svg';
  if (w < 1024) return 'poster';
  const gl = document.createElement('canvas').getContext('webgl2');
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    ?.saveData;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!gl || saveData || reduced || (navigator.hardwareConcurrency ?? 2) < 4) return 'poster';
  return 'live';
}
