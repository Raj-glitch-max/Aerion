import { test, expect } from '@playwright/test';

// Phase 10c: /about (§14.5, §10.5).
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();

test('5 sections in order with their headings (§14.5)', async ({ page }) => {
  await page.goto('/about');
  await expect(page).toHaveTitle('About — AERION | Pune');
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual([1, 2, 3, 4, 5].map((n) => `0${n} / 05`));
  await expect(page.locator('h1')).toHaveText(/We help local businesses get found\./);
  await expect(page.locator('.ab-story p')).toHaveCount(3);
  await expect(page.locator('.ab-note')).toHaveText('[Founders: rewrite this in your own words.]');
  const pr = (await page.locator('.ab-pr-t').allTextContents()).map(norm);
  expect(pr).toEqual([
    'Fixed prices, always written.',
    'You own everything.',
    'No fake reviews, no fake numbers.',
    'Engineers answer your messages.',
  ]);
  await expect(page.locator('#founders')).toHaveClass(/paper2/);
  await expect(
    page.getByRole('heading', { level: 2, name: /Two engineers\. No middlemen\./ }),
  ).toBeVisible();
  await expect(page.locator('.ab-founder')).toHaveCount(2);
  await expect(page.locator('.tl-step')).toHaveCount(4);
  await expect(page.locator('#where')).toHaveClass(/nt/);
  await expect(page.getByRole('heading', { level: 2, name: /Pune, Maharashtra\./ })).toBeVisible();
});

test('founders: 4:5 portrait slots, placeholder links are not dead links', async ({ page }) => {
  await page.goto('/about');
  const port = page.locator('.ab-port').first();
  const box = (await port.boundingBox()) ?? { width: 0, height: 0 };
  expect(Math.round(box.width)).toBe(220);
  expect(Math.round((box.height / box.width) * 100) / 100).toBe(1.25);
  await expect(page.locator('.ab-founder a[href="[link]"]')).toHaveCount(0);
  await expect(page.locator('.ab-founder .ln-ph')).toHaveCount(4);
  await expect(page.locator('.ab-role').last()).toHaveText('CO-FOUNDER · AUTOMATION AND CARE');
});

test('where we are: Pune map, areas, honest status, no map embed (§10.5)', async ({ page }) => {
  await page.goto('/about');
  const map = page.getByRole('img', { name: /Stylised aerial map of Pune/ });
  await expect(map).toBeVisible();
  await expect(page.locator('#where')).toContainText(
    'Pune and PCMC in person; all of Maharashtra online',
  );
  await expect(page.locator('.ab-status')).toHaveText('Founder-run, not yet incorporated.');
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.getByText(/Pvt Ltd|LLP/)).toHaveCount(0);
});

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/about');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
