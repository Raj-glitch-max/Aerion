/**
 * MP §11 curves.spec (static, over dist/ and src/): only the two curves; `linear` only in the
 * marquee, spinner and scrub contexts; no cubic-bezier outside [0,1] on y; no GSAP ease other
 * than aOut / aInOut / none, and none of the banned families anywhere in src/.
 */
import { test, expect } from '@playwright/test';
import { DIST, walk, read } from './helpers';

const ALLOWED = new Set(['.22,1,.36,1', '.65,0,.35,1']);
const norm = (s: string) =>
  s
    .replace(/\s+/g, '')
    .split(',')
    .map((n) => String(Number(n)).replace(/^0\./, '.'))
    .join(',');

test.skip(({ isMobile }) => isMobile, 'static: runs once');

test('only the two cubic-bezier curves ship, y within [0,1]', () => {
  const files = [...walk(DIST, /\.(css|js|html)$/), ...walk('src', /\.(css|ts|astro)$/)];
  const bad: string[] = [];
  for (const f of files) {
    for (const m of read(f).matchAll(/cubic-bezier\(([^)]*)\)/g)) {
      const raw = m[1] ?? '';
      if (raw.includes('${') || raw.includes('x1')) continue; // the bezier solver in ba.ts
      const v = norm(raw);
      const [, y1, , y2] = v.split(',').map(Number);
      if (!ALLOWED.has(v) || (y1 ?? 0) < 0 || (y1 ?? 0) > 1 || (y2 ?? 0) < 0 || (y2 ?? 0) > 1)
        bad.push(`${f}: cubic-bezier(${raw})`);
    }
  }
  expect(bad).toEqual([]);
});

test('transitions and animations name an allowed timing function', () => {
  const bad: string[] = [];
  for (const f of walk(DIST, /\.(css|html)$/)) {
    const css = read(f);
    for (const m of css.matchAll(
      /(?:^|[;{\s"])((?:transition|animation)(?:-timing-function)?)\s*:\s*([^;}"]+)/g,
    )) {
      const prop = m[1] ?? '';
      const val = (m[2] ?? '').trim();
      if (/^(none|inherit|initial|unset)$/.test(val)) continue;
      for (const part of val.split(/,(?![^(]*\))/)) {
        const p = part.trim();
        if (
          /\bsteps\(|\bease(-in|-out|-in-out)?\b(?!-)/.test(p.replace(/var\(--ease-[a-z]+\)/g, ''))
        )
          bad.push(`${f}: ${prop}: ${p}`);
        if (/\blinear\b/.test(p) && !/^(mq|spin)\b/.test(p) && !/^linear$/.test(p))
          bad.push(`${f}: linear outside the marquee/spinner: ${p}`);
        // a shorthand with a duration but no timing function falls back to `ease`
        if (
          prop.endsWith('transition') || prop.endsWith('animation')
            ? /\d(m?s)\b/.test(p) &&
              !/(0s|0ms)(?!\S)/.test(p.split(/\s+/)[1] ?? '') &&
              !/var\(--ease-|cubic-bezier|\blinear\b/.test(p)
            : false
        )
          bad.push(`${f}: no timing function (defaults to ease): ${prop}: ${p}`);
      }
    }
  }
  expect(bad).toEqual([]);
});

test('GSAP and WAAPI use only aOut, aInOut or none; no banned families in src/', () => {
  const bad: string[] = [];
  const BANNED =
    /\b(back|elastic|bounce|spring|overshoot|power[0-4]|expo|circ|sine)(\.(in|out|inOut))?\b/;
  for (const f of walk('src', /\.(ts|astro)$/)) {
    const src = read(f);
    for (const m of src.matchAll(/ease:\s*['"`]([^'"`]+)['"`]/g)) {
      if (!['aOut', 'aInOut', 'none'].includes(m[1] ?? '')) bad.push(`${f}: ease '${m[1]}'`);
    }
    for (const m of src.matchAll(/ease:\s*['"`]([^'"`]+)['"`]|easing:\s*['"`]([^'"`]+)['"`]/g)) {
      const v = m[1] ?? m[2] ?? '';
      if (BANNED.test(v)) bad.push(`${f}: ${v}`);
    }
  }
  expect(bad).toEqual([]);
});
