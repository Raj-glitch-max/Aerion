import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// §16.1 / §20.3: zero axe violations on every page. The list grows as pages are built.
const PAGES = ['/', '/dev/kitchen-sink'];

for (const path of PAGES) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}
