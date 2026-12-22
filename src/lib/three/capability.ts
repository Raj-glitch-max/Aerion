/** §9.11 Which hero renderer this device gets. Kept tiny: it runs before three.js is fetched. */
export type HeroMode = 'live' | 'poster' | 'svg';

/**
 * No graphics card: the processor draws every frame, too much work for a scene that keeps moving.
 * Chromium and Safari hide the name behind the extension; Firefox gives it directly.
 */
function software(gl: WebGL2RenderingContext): boolean {
  let name = String(gl.getParameter(gl.RENDERER));
  if (/^webkit/i.test(name)) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  }
  return /swiftshader|llvmpipe|software|basic render/i.test(name);
}

export function heroMode(): HeroMode {
  const w = innerWidth;
  if (w < 768) return 'svg';
  if (w < 1024) return 'poster';
  const gl = document.createElement('canvas').getContext('webgl2');
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    ?.saveData;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!gl || software(gl) || saveData || reduced || (navigator.hardwareConcurrency ?? 2) < 4)
    return 'poster';
  return 'live';
}
