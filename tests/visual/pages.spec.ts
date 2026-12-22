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
    await page.goto(path, { waitUntil: 'networkidle' });
    // every image loads now, not when a lazy threshold is crossed
    await page.evaluate(async () => {
      // phones use the accent font only when it arrives at once; here it must not depend on luck
      const rules = [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .flatMap((rule) => (rule instanceof CSSMediaRule ? [...rule.cssRules] : [rule]));
      const always = document.createElement('style');
      always.textContent = rules
        .filter((rule) => rule instanceof CSSFontFaceRule)
        .map((rule) => rule.cssText.replace(/font-display:\s*optional/, 'font-display: block'))
        .join('\n');
      document.head.append(always);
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
    const options = {
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      stylePath: 'tests/visual/hide-grain.css',
      maxDiffPixelRatio: 0.002,
      timeout: 20_000,
    } as const;
    if (path !== '/') {
      const name = path.slice(1).replace(/\//g, '-');
      await expect(page).toHaveScreenshot(`${name}.png`, options);
      return;
    }
    // one picture of the home page is over the 1 MiB a file may have, so it is compared in two
    // parts, cut where its middle section starts
    const { width, cut } = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      const tops = [...document.querySelectorAll('main > section')].map((el) =>
        Math.round(el.getBoundingClientRect().top + scrollY),
      );
      return {
        width: scrollWidth,
        cut: tops.find((top) => top >= scrollHeight / 2) ?? Math.round(scrollHeight / 2),
      };
    });
    for (const [name, y, end] of [
      ['home-1', 0, cut],
      ['home-2', cut, height],
    ] as const)
      await expect
        .soft(page)
        .toHaveScreenshot(`${name}.png`, { ...options, clip: { x: 0, y, width, height: end - y } });
  });
}
