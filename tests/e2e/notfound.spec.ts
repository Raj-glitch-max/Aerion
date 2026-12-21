import { test, expect } from '@playwright/test';

// Phase 10e: /404 (§14.7, §10.4, §8.18).

test('unknown URLs get status 404, noindex and the 404 page (§14.7)', async ({ page }) => {
  const res = await page.goto('/this/does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('h1')).toHaveText(/This page isn't on the map\./);
  await expect(page.locator('.nf .lead')).toHaveText(
    "The link may be old, or the page moved. Let's get you back on track.",
  );
  const btns = page.locator('.nf-btns a');
  await expect(btns).toHaveCount(3);
  await expect(btns.nth(0)).toHaveAttribute('href', '/');
  await expect(btns.nth(1)).toHaveAttribute('href', '/pricing');
  await expect(btns.nth(2)).toHaveAttribute('href', '/contact'); // FA §4
  await expect(btns).toHaveText(['Home', 'Pricing', 'Contact']);
});

test('lockup-only nav: no links, no CTAs, no menu, no action bar', async ({ page }) => {
  await page.goto('/nope');
  const nav = page.locator('header.nav');
  await expect(nav.locator('a')).toHaveCount(1);
  await expect(nav.locator('button')).toHaveCount(0);
  await expect(page.locator('[data-menu]')).toHaveCount(0);
  await expect(page.locator('.mbar')).toHaveCount(0);
});

test('split vertically centred in the viewport below the nav', async ({ page }) => {
  await page.goto('/nope');
  const h = await page.locator('.nf-in').evaluate((el) => el.getBoundingClientRect().height);
  const vh = await page.evaluate(() => innerHeight);
  expect(h).toBeGreaterThanOrEqual(vh - 72 - 1);
  await expect(
    page.getByRole('img', { name: /AERION mark drawn as four city blocks/ }),
  ).toBeVisible();
});

test('the beacon wanders once and settles; reduced motion starts settled (§8.18)', async ({
  page,
}) => {
  await page.goto('/nope');
  await expect(page.locator('html')).toHaveClass(/motion-ready/, { timeout: 5000 });
  const b = page.locator('[data-wander]');
  const anim = await b.evaluate((el) =>
    el.getAnimations().map((a) => (a.effect as KeyframeEffect).getComputedTiming().iterations),
  );
  expect(anim).toEqual([1]);
  await expect
    .poll(() => b.evaluate((el) => el.getAnimations().map((a) => a.playState)), { timeout: 5000 })
    .toEqual(['finished']);
  const settled = await b.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  expect(settled).toBeGreaterThan(50);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/nope');
  expect(await b.evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(await b.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeCloseTo(
    settled,
    0,
  );
});

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/nope');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
