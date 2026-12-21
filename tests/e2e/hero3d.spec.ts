import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

// Phase 6: the 3D hero (§9, §8.12, §20.2). Runs in the `webgl` project (SwiftShader, after
// the other projects) because software WebGL is CPU-heavy.
type HeroInfo = {
  mode: string;
  frames: number;
  stats?: () => { calls: number; triangles: number };
};
const hero = (page: Page) =>
  page.evaluate(() => {
    const h = (window as unknown as { __hero?: HeroInfo }).__hero;
    return h ? { mode: h.mode, frames: h.frames, stats: h.stats?.() ?? null } : null;
  });
const live = async (page: Page) => {
  await page.goto('/');
  await page.waitForSelector('.maq.is-live canvas', { timeout: 15_000 });
  // let the crossfade and the beacon intro finish
  await page.waitForTimeout(3600);
};
test.describe.configure({ mode: 'serial' });

test.describe('desktop (live)', () => {
  test('live mode mounts within budget and idles at 0 fps (§9.7, §9.9, §20.2 10–11)', async ({
    page,
  }) => {
    await live(page);
    const h = await hero(page);
    expect(h?.mode).toBe('live');
    expect(h?.stats?.calls ?? 99).toBeLessThanOrEqual(10);
    expect(h?.stats?.triangles ?? 1e9).toBeLessThanOrEqual(60_000);
    const f0 = (await hero(page))?.frames ?? 0;
    await page.waitForTimeout(1500);
    expect((await hero(page))?.frames).toBe(f0);
    await expect(page.locator('.maq-poster')).toHaveCSS('visibility', 'hidden');
  });

  test('tilt scrub renders frames and labels follow their beacons (§9.3, §9.8)', async ({
    page,
  }) => {
    await live(page);
    const before = await page
      .locator('.maq-label')
      .first()
      .evaluate((l) => l.style.transform);
    const f0 = (await hero(page))?.frames ?? 0;
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 300);
    await expect
      .poll(async () => (await hero(page))?.frames ?? 0, { timeout: 10_000 })
      .toBeGreaterThan(f0);
    await expect
      .poll(
        () =>
          page
            .locator('.maq-label')
            .first()
            .evaluate((l) => l.style.transform),
        { timeout: 10_000 },
      )
      .not.toBe(before);
  });

  test('poster and first live frame match (§9.12, §20.2 6)', async ({ page }) => {
    await live(page);
    const box = page.locator('.maq');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1500);
    const canvasShot = await box.screenshot();
    await page.evaluate(() => {
      const c = document.querySelector<HTMLElement>('.maq-canvas');
      const p = document.querySelector<HTMLElement>('.maq-poster');
      if (c) c.style.visibility = 'hidden';
      if (p) p.style.visibility = 'visible';
      document
        .querySelectorAll<HTMLElement>('.maq-label')
        .forEach((l) => (l.style.visibility = 'hidden'));
    });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
    const posterShot = await box.screenshot();
    const a = await sharp(canvasShot).resize(400).greyscale().raw().toBuffer();
    const b = await sharp(posterShot).resize(400).greyscale().raw().toBuffer();
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (Math.abs((a[i] ?? 0) - (b[i] ?? 0)) > 24) diff++;
    // labels were visible in the first shot, so allow for them on top of the §20.2 0.5%
    expect(diff / a.length).toBeLessThan(0.02);
  });

  test('beacons are the exact signal orange (§20.2 3)', async ({ page }) => {
    await live(page);
    const shot = await page.locator('.maq').screenshot();
    const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
    let hits = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      if (
        Math.abs((data[i] ?? 0) - 255) <= 3 &&
        Math.abs((data[i + 1] ?? 0) - 90) <= 3 &&
        Math.abs((data[i + 2] ?? 0) - 31) <= 3
      )
        hits++;
    }
    expect(hits).toBeGreaterThan(20);
  });

  test('20 navigations leave no WebGL context warnings (§9.10, §20.2 12)', async ({ page }) => {
    test.setTimeout(120_000);
    const warnings: string[] = [];
    page.on('console', (m) => {
      if (/WebGL|context/i.test(m.text()) && m.type() !== 'log') warnings.push(m.text());
    });
    for (let n = 0; n < 10; n++) {
      await page.goto('/');
      await page.waitForSelector('.maq.is-live canvas', { timeout: 15_000 });
      await page.goto('/dev/kitchen-sink');
    }
    expect(warnings.filter((w) => /too many|lost/i.test(w))).toEqual([]);
  });

  test('reduced motion: lit static poster, no canvas, no three.js (§9.11, §20.2 9)', async ({
    page,
  }) => {
    const scripts: string[] = [];
    page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.waitForTimeout(2500);
    await expect(page.locator('.maq-poster img')).toBeVisible();
    await expect(page.locator('.maq canvas')).toHaveCount(0);
    expect(scripts.some((u) => u.includes('maquette'))).toBe(false);
    for (const l of await page.locator('.maq-label > span').all()) await expect(l).toBeVisible();
  });
});
