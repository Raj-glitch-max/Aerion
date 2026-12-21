import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// §16.1: zero violations with the overlays open too.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

test('axe: mega panel open (desktop)', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('desktop'));
  await page.goto('/dev/kitchen-sink');
  await page.locator('[data-mega-trigger]').click();
  await expect(page.locator('#mega')).toBeVisible();
  // let the staggered item entrance finish (axe reads mid-fade colours)
  await page.waitForTimeout(800);
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(r.violations, JSON.stringify(r.violations, null, 2)).toEqual([]);
});

test('axe: mobile menu open (mobile)', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('mobile'));
  await page.goto('/dev/kitchen-sink');
  await page.locator('[data-menu-trigger]').click();
  await expect(page.locator('#menu')).toBeVisible();
  await page.waitForTimeout(800);
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(r.violations, JSON.stringify(r.violations, null, 2)).toEqual([]);
});
