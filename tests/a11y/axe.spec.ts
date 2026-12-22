import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// §16.1 / §20.3: zero axe violations on every page. The list grows as pages are built.
const PAGES = [
  '/',
  '/clinics',
  '/coaching-institutes',
  '/whatsapp-automation',
  '/work',
  '/work/smile-dental',
  '/work/example-classes',
  '/free-audit',
  '/about',
  '/careers',
  '/careers/open-application',
  '/careers/applied',
  '/contact',
  '/404',
  '/privacy',
  '/grievance',
  '/dev/kitchen-sink',
];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const path of PAGES) {
  // 1. The whole page in its static state (class colours, everything in its final state).
  test(`axe: ${path} (static, full page)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const res = await page.goto(path);
    // an address that is gone would scan the 404 page instead
    expect(res?.ok()).toBe(true);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });

  // 2. With motion, each surface as the visitor sees it: scrolled into place, reveals and the
  //    night scrub settled. Off-screen sections are mid-scrub by design (§8.9), so a full-page
  //    scan under motion would judge colours nobody sees (D-034).
  test(`axe: ${path} (motion, each section as seen)`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(path);
    await expect(page.locator('html')).toHaveClass(/motion-ready/);
    const all: unknown[] = [];
    const nav = await new AxeBuilder({ page }).withTags(TAGS).include('[data-nav]').analyze();
    all.push(...nav.violations);
    const count = await page.locator('main > .sec, main > section, footer').count();
    for (let i = 0; i < count; i++) {
      await page.evaluate((idx) => {
        const el = document.querySelectorAll('main > .sec, main > section, footer')[idx];
        if (el) window.scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.1);
      }, i);
      await page.waitForTimeout(1400);
      // "as seen" means settled: let finite animations (e.g. a play-once hero chat) finish
      await page.waitForFunction(
        () =>
          document
            .getAnimations()
            .every(
              (a) =>
                a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity,
            ),
        undefined,
        { timeout: 8000 },
      );
      await page.evaluate((idx) => {
        const list = document.querySelectorAll('main > .sec, main > section, footer');
        list[idx]?.setAttribute('data-axe-scope', '');
      }, i);
      const r = await new AxeBuilder({ page }).withTags(TAGS).include('[data-axe-scope]').analyze();
      await page.evaluate(() =>
        document.querySelector('[data-axe-scope]')?.removeAttribute('data-axe-scope'),
      );
      all.push(...r.violations);
    }
    expect(all, JSON.stringify(all, null, 2)).toEqual([]);
  });
}
