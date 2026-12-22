/**
 * §20.3 visual regression: every page at 390, 768, 1024, 1440 and 1920 with reduced motion on
 * (deterministic), against the approved baselines in tests/visual/pages.spec.ts-snapshots/.
 * Update after an approved change: `npm run test:visual -- --update-snapshots`, then look at
 * every changed image before committing it.
 */
import { test, expect } from '@playwright/test';
import { PAGES } from '../motion/helpers';

test.use({ reducedMotion: 'reduce' });
test.describe.configure({ mode: 'parallel' });

for (const path of PAGES) {
  test(`${path}`, async ({ page }) => {
    test.setTimeout(90_000);
    // phones use the accent font only when it arrives at once; here it must not depend on luck
    await page.route('**/*.css', async (route) => {
      const response = await route.fetch();
      const css = (await response.text()).replaceAll('font-display:optional', 'font-display:block');
      await route.fulfill({ response, body: css });
    });
    await page.goto(path, { waitUntil: 'networkidle' });
    // every image loads now, not when a lazy threshold is crossed
    await page.evaluate(async () => {
      document
        .querySelectorAll<HTMLImageElement>('img[loading="lazy"]')
        .forEach((i) => (i.loading = 'eager'));
      // fonts.ready can resolve before a face that is used is even requested: load every face
      await Promise.all([...document.fonts].map((f) => f.load().catch(() => null)));
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((i) =>
          i.complete ? null : new Promise((r) => ((i.onload = r), (i.onerror = r))),
        ),
      );
    });
    // the page has settled once its height stays the same for half a second
    let height = -1;
    await expect
      .poll(
        async () => {
          const before = height;
          height = await page.evaluate(() => document.documentElement.scrollHeight);
          return height === before;
        },
        { intervals: [500], timeout: 15_000 },
      )
      .toBe(true);
    const name = path === '/' ? 'home' : path.slice(1).replace(/\//g, '-');
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      stylePath: 'tests/visual/hide-grain.css',
      maxDiffPixelRatio: 0.002,
      timeout: 20_000,
    });
  });
}
