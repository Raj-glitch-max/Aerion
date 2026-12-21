/**
 * MP §11 interrupt.spec: rapid input never leaves a control in a stuck or mismatched state.
 */
import { test, expect } from '@playwright/test';

test('FAQ row clicked 6 times in 200ms ends closed and settled', async ({ page }) => {
  await page.goto('/');
  const q = page.locator('#faq-q-1');
  await q.scrollIntoViewIfNeeded();
  for (let i = 0; i < 6; i++) {
    await q.dispatchEvent('click');
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(400);
  await expect(q).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#faq-a-1')).not.toHaveClass(/open/);
  const h = async () => page.locator('#faq-a-1').evaluate((e) => e.getBoundingClientRect().height);
  const a = await h();
  await page.waitForTimeout(100);
  expect(await h()).toBe(a);
  expect(await page.locator('[data-animating]').count()).toBe(0);
});

test('segmented control alternated 3 times ends on the last choice', async ({ page }) => {
  await page.goto('/');
  const seg = page.locator('#price-vert');
  await seg.scrollIntoViewIfNeeded();
  const b = seg.locator('button');
  for (const i of [1, 0, 1]) await b.nth(i).dispatchEvent('click');
  await page.waitForTimeout(400);
  await expect(b.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(b.nth(0)).toHaveAttribute('aria-pressed', 'false');
});

test('image accordion: panels 1–4 within 150ms end on panel 4', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the accordion is ≥1024px');
  await page.goto('/');
  await page.locator('#for').scrollIntoViewIfNeeded();
  for (const i of [0, 1, 2, 3]) {
    await page.locator(`#whoa-tab-${i}`).dispatchEvent('click');
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(400);
  await expect(page.locator('[data-who]')).toHaveAttribute('data-active', '3');
  await expect(page.locator('#whoa-tab-3')).toHaveAttribute('aria-selected', 'true');
  const cols = await page
    .locator('[data-who]')
    .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').map(parseFloat));
  expect(Math.max(...cols)).toBe(cols[3]);
});

test('mega panel hovered in and out 5 times ends closed', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop nav');
  await page.goto('/');
  const t = page.locator('[data-mega-trigger]');
  const box = await t.boundingBox();
  if (!box) throw new Error('no trigger');
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(150);
    await page.mouse.move(box.x + box.width / 2, 600);
    await page.mouse.move(20, 800);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(600);
  await expect(t).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[data-mega]')).toBeHidden();
  await expect(page.locator('.mega-scrim')).not.toHaveClass(/\bon\b/);
});

test('quote sheet toggled 4 times ends closed', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the sheet is ≤900px');
  await page.goto('/pricing');
  const bar = page.locator('[data-sum-toggle]');
  await bar.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4; i++) await bar.dispatchEvent('click');
  await page.waitForTimeout(500);
  await expect(bar).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[data-sum]')).not.toHaveClass(/is-open/);
  await expect(page.locator('#sum-body')).toBeHidden();
});
