import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// Static guards over the source: hard rules from CLAUDE.md, §3.1, §3.7 and §8.2.
// They run once (desktop project only); they don't need a browser.

// The §3.1 palette, exactly as the design system defines it.
const PALETTE = new Map([
  ['--paper', '#F5F3EE'],
  ['--paper-2', '#ECE9E2'],
  ['--paper-3', '#E2DED4'],
  ['--line', '#D9D5CC'],
  ['--ink', '#0B0B0A'],
  ['--ink-2', '#55534E'],
  ['--ink-3', '#8A877F'],
  ['--body-ink', '#2B2A27'],
  ['--night', '#0A0B0D'],
  ['--night-2', '#14161A'],
  ['--night-line', '#24272D'],
  ['--on-night', '#F2EFE8'],
  ['--on-night-2', '#A3A09A'],
  ['--signal', '#FF5A1F'],
  ['--signal-ink', '#D9400E'],
  ['--signal-soft', '#FFE3D6'],
  ['--glow', '#FFB27A'],
  ['--wa-green', '#25D366'],
  ['--wa-bubble', '#D9FDD3'],
  ['--chat-bg', '#EFEAE2'],
]);
// §9–§10 maquette face colours (day blocks, night blocks, the lit pin building).
const MAQUETTE = [
  '#FFB27A',
  '#C9773F',
  '#9E5A2E',
  '#FF5A1F',
  '#FBFAF6',
  '#E9E5DC',
  '#DDD8CD',
  '#1A1C21',
  '#121417',
  '#0E0F12',
];

function files(dir: string, exts: string[]): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p, exts);
    return exts.some((e) => p.endsWith(e)) ? [p] : [];
  });
}
const SOURCES = files('src', ['.css', '.astro', '.ts']);

test.beforeEach(() => test.skip(test.info().project.name !== 'desktop', 'static check'));

test('tokens.css carries every §3.1 colour exactly', () => {
  const tokens = readFileSync('src/styles/tokens.css', 'utf8');
  expect(PALETTE.size).toBe(20);
  for (const [name, hex] of PALETTE) {
    // Prettier lowercases hex colours; the value must still be the same colour.
    expect(tokens.toUpperCase(), name).toContain(`${name}: ${hex};`.toUpperCase());
  }
});

test('no colour outside the palette in source', () => {
  // #FFFFFF is the incoming chat bubble (§3.1 contrast table); rgba(11,11,10,…) is the --ink shadow.
  // §9–§10 name the maquette face colours (day blocks, night blocks, the lit pin building).
  const allowed = new Set([...PALETTE.values(), ...MAQUETTE, '#FFFFFF', '#FFF']);
  const offenders: string[] = [];
  for (const f of SOURCES) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
      const hex = m[0].toUpperCase();
      if (!allowed.has(hex)) offenders.push(`${f}: ${m[0]}`);
    }
    for (const m of src.matchAll(/rgba?\(([^)]*)\)/g)) {
      // translucent palette colours only: ink (shadow), paper and night (nav), signal (glow)
      if (
        !/^\s*(11,\s*11,\s*10|245,\s*243,\s*238|10,\s*11,\s*13|255,\s*90,\s*31)\s*,/.test(
          m[1] ?? '',
        )
      )
        offenders.push(`${f}: ${m[0]}`);
    }
  }
  expect(offenders).toEqual([]);
});

test('only the two easing curves, no spring or bounce', () => {
  const offenders: string[] = [];
  for (const f of SOURCES) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/cubic-bezier\(([^)]*)\)/g)) {
      const v = (m[1] ?? '').replace(/\s/g, '').replace(/(^|,)0\./g, '$1.');
      if (v !== '.22,1,.36,1' && v !== '.65,0,.35,1') offenders.push(`${f}: ${m[0]}`);
    }
    // Bare CSS keyword easings (not var(--ease-out) or class names) and spring-like names.
    // (`ease:` as a GSAP/WAAPI property name is fine; its value is checked below.)
    for (const m of src.matchAll(/(?<![-\w.])(ease|ease-in|ease-out|ease-in-out)(?![-\w:])/g)) {
      offenders.push(`${f}: ${m[0]}`);
    }
    // GSAP eases: only the two named curves (§8.2), or 'none' for scrubbed mappings.
    for (const m of src.matchAll(/\bease:\s*([^,}\n]+)/g)) {
      const v = (m[1] ?? '').trim();
      if (!/^('aOut'|'aInOut'|'none'|EASE_OUT|EASE_INOUT|ease)$/.test(v))
        offenders.push(`${f}: ${m[0]}`);
    }
    for (const m of src.matchAll(/parseEase\(([^)]*)\)/g)) {
      if (!/^'(aOut|aInOut)'$/.test((m[1] ?? '').trim())) offenders.push(`${f}: ${m[0]}`);
    }
    for (const m of src.matchAll(/\b(bounce|elastic|spring|back\.out|steps\()/gi)) {
      offenders.push(`${f}: ${m[0]}`);
    }
  }
  expect(offenders).toEqual([]);
});

test('never "Pvt Ltd" or "LLP"', () => {
  for (const f of SOURCES) {
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/Pvt\.? Ltd|\bLLP\b/);
  }
});
