/**
 * MP §11 hick.spec: few choices at each decision point. At ≥901px the nav has five items and the
 * mega panel five compartments; the audit form asks for at most five fields plus consent; Home 06
 * offers four options; and while scrolling Home, the verticals and Careers, at most one primary
 * CTA link is on screen in the page body (the nav and the mobile action bar are chrome).
 */
import { test, expect } from '@playwright/test';

test.describe('desktop structure', () => {
  test.skip(({ isMobile }) => isMobile, '≥901px structure');

  test('five nav items, five mega compartments, four Home 06 options', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.nav .nav-l')).toHaveCount(5);
    await expect(page.locator('[data-mega] .mega-item')).toHaveCount(5);
    await expect(page.locator('[data-who] [role=tab]')).toHaveCount(4);
  });
});

for (const path of ['/', '/free-audit']) {
  test(`the audit form on ${path} has at most 5 fields plus consent`, async ({ page }) => {
    await page.goto(path);
    const n = await page
      .locator('form[data-audit-form]')
      .first()
      .evaluate(
        (f) =>
          [...f.querySelectorAll('input, select, textarea')].filter(
            (el) =>
              !(el as HTMLInputElement).matches(
                '[type=hidden], [type=checkbox], [name=website], [tabindex="-1"]',
              ) && !el.closest('[aria-hidden="true"], .hp'),
          ).length,
      );
    expect(n).toBeLessThanOrEqual(5);
  });
}

for (const path of ['/', '/clinics', '/coaching-institutes', '/careers']) {
  test(`one primary CTA in view at a time on ${path}`, async ({ page }) => {
    await page.goto(path);
    const worst = await page.evaluate(async () => {
      let max = 0;
      let where = '';
      const h = document.documentElement.scrollHeight;
      for (let y = 0; y < h; y += innerHeight / 2) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
        const seen = [
          ...document.querySelectorAll<HTMLElement>('main [data-cta="primary"]'),
        ].filter((el) => {
          if (el.closest('.mbar, .nav, [hidden]')) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
        });
        if (seen.length > max) {
          max = seen.length;
          where = `${y}: ${seen.map((s) => s.textContent?.trim()).join(' | ')}`;
        }
      }
      return { max, where };
    });
    expect(worst.max, worst.where).toBeLessThanOrEqual(1);
  });
}
