/**
 * MP §11 stage.spec: with the mega panel open the scrim is there and the page stays interactive;
 * every staged state keeps AA text contrast (axe color-contrast, zero violations).
 */
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

test.skip(({ isMobile }) => isMobile, 'desktop staging');

test('mega open: scrim on, main not inert, contrast holds', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-mega-trigger]').click();
  await expect(page.locator('.mega-scrim')).toHaveClass(/\bon\b/);
  expect(await page.locator('main').evaluate((m) => (m as HTMLElement).inert)).toBe(false);
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  expect(r.violations).toEqual([]);
});

test('image accordion active state and exploded end state keep contrast', async ({ page }) => {
  await page.goto('/');
  await page.locator('#for').scrollIntoViewIfNeeded();
  await page.locator('#whoa-tab-1').click();
  await page.waitForTimeout(500);
  const a = await new AxeBuilder({ page }).include('#for').withRules(['color-contrast']).analyze();
  expect(a.violations).toEqual([]);
  await page.locator('[data-exploded]').scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, 300));
  await page.waitForTimeout(1500);
  const x = await new AxeBuilder({ page })
    .include('[data-exploded]')
    .withRules(['color-contrast'])
    .analyze();
  expect(x.violations).toEqual([]);
});
