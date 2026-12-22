/**
 * MP §11 frames.spec (smoothness): record rAF deltas while the wheel scrolls 40px every 16ms,
 * per segment (whole page, pinned story, Work track, configurator, exploded view). Drop the
 * first 30 frames; p95 ≤ 25ms and max ≤ 100ms, median of three runs. Results are written to
 * test-results/perf-baseline.md, one table per viewport. Throttle: see THROTTLE below and D-108.
 */
import { test, expect, type Page } from '@playwright/test';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { throttle } from './helpers';

const THROTTLE = Number(process.env['FRAMES_THROTTLE'] ?? 4);

type Seg = { page: string; name: string; from: string; px: number };
const SEGMENTS: Seg[] = [
  { page: '/', name: 'Home, whole page', from: 'body', px: 0 },
  { page: '/', name: 'Home 04 pinned story', from: '[data-story]', px: 3200 },
  { page: '/', name: 'Home 05 exploded view', from: '#kit', px: 900 },
  { page: '/', name: 'Home 09 Work track', from: '#work', px: 2400 },
  { page: '/pricing', name: 'Pricing configurator', from: '#quote', px: 1600 },
];

async function run(page: Page, seg: Seg): Promise<{ p95: number; max: number; n: number }> {
  // D-108: a 2-core profile, as the mid-range devices MP §12 targets: the hero takes its poster
  // path (the live WebGL scene renders in software GL here; its frame budget is hero3d.spec's)
  // and scrolling stays native (D-110)
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }),
  );
  await page.goto(seg.page);
  await page.waitForTimeout(1500);
  if (seg.from !== 'body')
    await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY - 40);
    }, seg.from);
  await page.waitForTimeout(600);
  if (THROTTLE > 1) await throttle(page, THROTTLE);
  await page.evaluate(() => {
    const w = window as unknown as { __f: number[]; __stop: boolean };
    w.__f = [];
    w.__stop = false;
    let l = performance.now();
    const t = (n: number) => {
      w.__f.push(n - l);
      l = n;
      if (!w.__stop) requestAnimationFrame(t);
    };
    requestAnimationFrame(t);
  });
  const total =
    seg.px || (await page.evaluate(() => document.documentElement.scrollHeight - innerHeight));
  await page.mouse.move(8, 450); // the left margin: the pointer hovers no card while scrolling
  for (let y = 0; y < total; y += 40) {
    await page.mouse.wheel(0, 40);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(300);
  const f = await page.evaluate(() => {
    const w = window as unknown as { __f: number[]; __stop: boolean };
    w.__stop = true;
    return w.__f.slice(30);
  });
  if (THROTTLE > 1) await throttle(page, 1);
  const s = [...f].sort((a, b) => a - b);
  return {
    p95: Math.round(s[Math.floor(s.length * 0.95)] ?? 0),
    max: Math.round(s[s.length - 1] ?? 0),
    n: s.length,
  };
}

// Playwright's trace screencast renders every frame again: it is measurement overhead, not site cost
test.use({ trace: 'off', video: 'off' });

const VIEWS = ['1440×900', '390×844'] as const;
const outFor = (view: string) => `test-results/frames-${view.replace('×', 'x')}.json`;

test.describe('frames', () => {
  test.setTimeout(240_000);
  for (const seg of SEGMENTS) {
    test(`${seg.name}: p95 ≤ 25ms, max ≤ 100ms`, async ({ page }) => {
      const vp = page.viewportSize();
      const OUT = outFor(`${vp?.width ?? 0}×${vp?.height ?? 0}`);
      const runs = [];
      for (let i = 0; i < 3; i++) runs.push(await run(page, seg));
      runs.sort((a, b) => a.p95 - b.p95);
      const med = runs[1] ?? runs[0] ?? { p95: 0, max: 0, n: 0 };
      const all = existsSync(OUT)
        ? (JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, string>)
        : {};
      all[seg.name] = `| ${seg.name} | ${med.p95} | ${med.max} | ${med.n} |`;
      writeFileSync(OUT, JSON.stringify(all));
      expect(med.p95, JSON.stringify(runs)).toBeLessThanOrEqual(25);
      expect(med.max, JSON.stringify(runs)).toBeLessThanOrEqual(100);
    });
  }
  // One table per viewport, each from that viewport's last run (MP §11: both are gates)
  test.afterAll(() => {
    const file = 'test-results/perf-baseline.md';
    const head = existsSync(file) ? (readFileSync(file, 'utf8').split('\n## Frames')[0] ?? '') : '';
    const day = new Date().toISOString().slice(0, 10);
    const tables = VIEWS.filter((v) => existsSync(outFor(v))).map((v) => {
      const rows = JSON.parse(readFileSync(outFor(v), 'utf8')) as Record<string, string>;
      const body = SEGMENTS.map((sg) => rows[sg.name])
        .filter(Boolean)
        .join('\n');
      return `\n## Frames, ${v} (${day}, ${THROTTLE}× CPU, headless Chromium, median of 3)\n\n| Segment | p95 ms | max ms | frames |\n|---|---|---|---|\n${body}\n`;
    });
    if (tables.length) writeFileSync(file, `${head}${tables.join('')}`);
  });
});
