import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

// The 3D hero (§9, §8.12, §20.2). Runs in the `webgl` project (SwiftShader, after
// the other projects) because software WebGL is CPU-heavy.
type HeroInfo = {
  mode: string;
  frames: number;
  stats?: () => { calls: number; triangles: number };
  life?: { v: number };
};
type WithHero = { __hero?: HeroInfo };
const hero = (page: Page) =>
  page.evaluate(() => {
    const h = (window as unknown as WithHero).__hero;
    return h ? { mode: h.mode, frames: h.frames, stats: h.stats?.() ?? null } : null;
  });
const frames = async (page: Page) => (await hero(page))?.frames ?? 0;
/** frames drawn in the next `ms` */
const drawn = async (page: Page, ms: number) => {
  const before = await frames(page);
  await page.waitForTimeout(ms);
  return (await frames(page)) - before;
};
/** by keyboard: a click would move the pointer, and the camera follows the pointer */
const button = (page: Page) => page.locator('[data-hero-pause]');
const toggle = async (page: Page, then: 'Pause' | 'Play') => {
  await button(page).press('Enter');
  await expect(button(page)).toHaveAttribute('aria-label', `${then} the animation`);
};
/** Mounted, crossfade and beacon intro over. `still`: paused from the start, so it is at rest. */
const live = async (page: Page, still = false) => {
  await page.goto('/');
  await page.waitForSelector('.maq.is-live canvas', { timeout: 15_000 });
  if (still) await toggle(page, 'Play');
  await page.waitForTimeout(3600);
};
/** puts the scene `seconds` into its own movement and waits for the frame */
const seek = async (page: Page, seconds: number) => {
  await page.evaluate((v) => {
    const h = (window as unknown as WithHero).__hero;
    if (h?.life) h.life.v = v;
  }, seconds);
  await page.waitForTimeout(250);
};
test.describe.configure({ mode: 'serial' });
// These browsers draw in software, where the site keeps to the still picture (capability.ts), so
// they say they have a graphics card.
test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    const get = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name: number): unknown {
      const value: unknown = get.call(this, name);
      return typeof value === 'string' ? value.replace(/swiftshader/gi, 'Graphics') : value;
    };
  }),
);

test.describe('desktop (live)', () => {
  test('live mode mounts within budget and draws nothing while paused (§9.7, §9.9, §20.2 10–11)', async ({
    page,
  }) => {
    await live(page, true);
    const h = await hero(page);
    expect(h?.mode).toBe('live');
    expect(h?.stats?.calls ?? 99).toBeLessThanOrEqual(10);
    expect(h?.stats?.triangles ?? 1e9).toBeLessThanOrEqual(60_000);
    expect(await drawn(page, 1500)).toBe(0);
    await expect(page.locator('.maq-poster')).toHaveCSS('visibility', 'hidden');
  });

  test('the scene moves by itself, its button stops it, and it rests out of view (D-154)', async ({
    page,
  }) => {
    await live(page);
    const label = page.locator('.maq-label').first();
    const at = () => label.evaluate((l) => l.style.transform);
    // it starts slowly, from rest
    await page.waitForTimeout(2000);
    const start = await at();
    const n = await drawn(page, 2000);
    expect(n).toBeGreaterThan(8);
    // its own movement is drawn at half the usual rate; a beacon lighting up takes a little more
    expect(n).toBeLessThan(100);
    expect(await at()).not.toBe(start);
    await expect.poll(() => page.locator('.maq-label.is-lit').count()).toBe(1);

    await toggle(page, 'Play');
    await expect(page.locator('.maq-label.is-lit')).toHaveCount(0);
    await page.waitForTimeout(900);
    expect(await drawn(page, 1000)).toBe(0);

    await toggle(page, 'Pause');
    expect(await drawn(page, 1500)).toBeGreaterThan(4);
    await page.evaluate(() => window.scrollTo(0, 3000));
    await expect(page.locator('.h-hero-host')).not.toBeInViewport();
    await page.waitForTimeout(500);
    expect(await drawn(page, 1000)).toBe(0);
  });

  test('labels keep clear of each other and inside the window in every pose (§9.8)', async ({
    page,
  }) => {
    await live(page, true);
    for (const [width, height] of [
      [1024, 768],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      for (const [x, y] of [
        [4, 80],
        [width - 4, height - 40],
      ] as const) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(1200);
        // rest, a quarter and half of the turn: the other half runs the same way back
        for (const seconds of [0, 6, 12]) {
          await seek(page, seconds);
          const boxes = await page.locator('.maq-label > span').evaluateAll((els) =>
            els.map((e) => {
              const r = e.getBoundingClientRect();
              return { text: e.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom };
            }),
          );
          expect(boxes).toHaveLength(3);
          for (const [i, a] of boxes.entries()) {
            const where = `${a.text} at ${width}, pointer ${x},${y}, ${seconds}s`;
            expect(a.l, where).toBeGreaterThanOrEqual(0);
            expect(a.r, where).toBeLessThanOrEqual(width);
            for (const b of boxes.slice(i + 1))
              expect(
                a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t,
                `${where}, against ${b.text}`,
              ).toBe(true);
          }
        }
      }
    }
  });

  test('tilt scrub renders frames and labels follow their beacons (§9.3, §9.8)', async ({
    page,
  }) => {
    await live(page, true);
    const label = page.locator('.maq-label').first();
    const at = () => label.evaluate((l) => l.style.transform);
    await page.mouse.move(700, 450);
    await expect.poll(() => drawn(page, 400), { timeout: 10_000 }).toBe(0);
    const before = await at();
    const f0 = await frames(page);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => frames(page), { timeout: 10_000 }).toBeGreaterThan(f0);
    await expect.poll(at, { timeout: 10_000 }).not.toBe(before);
  });

  test('poster and first live frame match (§9.12, §20.2 6)', async ({ page }) => {
    await live(page, true);
    const box = page.locator('.maq');
    await page.addStyleTag({ content: '.maq-label { visibility: hidden }' });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => drawn(page, 400), { timeout: 10_000 }).toBe(0);
    const canvasShot = await box.screenshot();
    await page.addStyleTag({
      content: '.maq-canvas { visibility: hidden } .maq-poster { visibility: visible !important }',
    });
    await page.waitForTimeout(300);
    const posterShot = await box.screenshot();
    const a = await sharp(canvasShot).resize(400).greyscale().raw().toBuffer();
    const b = await sharp(posterShot).resize(400).greyscale().raw().toBuffer();
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (Math.abs((a[i] ?? 0) - (b[i] ?? 0)) > 24) diff++;
    expect(diff / a.length).toBeLessThan(0.005);
  });

  test('a lost graphics context leaves the picture, its labels in place (§9.10)', async ({
    page,
  }) => {
    await live(page);
    await page.locator('.maq-canvas').evaluate((c: HTMLCanvasElement) => {
      c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    });
    await expect(page.locator('.maq-poster')).toHaveCSS('visibility', 'visible');
    // on the picture each label stands at the place written in the markup
    const off = await page.locator('.maq-label').evaluateAll((els) =>
      els.map((e) => {
        const l = e as HTMLElement;
        const box = l.offsetParent?.getBoundingClientRect();
        const r = l.getBoundingClientRect();
        if (!box) return 999;
        return Math.hypot(
          r.left - box.left - (parseFloat(l.style.left) / 100) * box.width,
          r.top - box.top - (parseFloat(l.style.top) / 100) * box.height,
        );
      }),
    );
    expect(Math.max(...off)).toBeLessThan(2);
    // and the beacons keep lighting up
    await expect.poll(() => page.locator('.maq-label.is-lit').count(), { timeout: 5000 }).toBe(1);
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
    // nothing moves, so there is nothing to pause
    await expect(button(page)).toBeHidden();
    await expect(page.locator('.is-lit')).toHaveCount(0);
  });
});
