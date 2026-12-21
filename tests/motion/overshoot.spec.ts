/**
 * MP §11 overshoot.spec: nothing passes its target. Button presses never scale above 1; the pin
 * never drops below its roof and its squash returns to 1 without exceeding it; the quote sheet's
 * settle never crosses open; the accordion body's opacity never exceeds 1.
 */
import { test, expect } from '@playwright/test';
import { sample } from './helpers';

test('a button press and release never scales above 1', async ({ page }) => {
  await page.goto('/pricing');
  const btn = page.locator('main .btn').first();
  await btn.scrollIntoViewIfNeeded();
  // keep the page: only the press is under test
  await btn.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()));
  const box = await btn.boundingBox();
  if (!box) throw new Error('no button');
  await page.mouse.move(box.x + 10, box.y + 10);
  const s = sample(page, 'main .btn', 500);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.up();
  const frames = await s;
  expect(Math.max(...frames.map((f) => f.a))).toBeLessThanOrEqual(1.001);
});

test('the pin lands without passing the roof; the squash returns to exactly 1', async ({
  page,
}) => {
  await page.goto('/');
  const ok = await page.evaluate(() => document.documentElement.classList.contains('motion'));
  test.skip(!ok, 'motion only');
  await page.waitForTimeout(1500);
  const s = sample(page, '#audit .pin-fall', 1800);
  await page.evaluate(() => {
    const el = document.querySelector('#audit');
    if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.3);
  });
  const f = await s;
  expect(f.length).toBeGreaterThan(10);
  // y (f) runs from −126 to 0 and never goes below the roof (positive)
  expect(Math.max(...f.map((x) => x.f))).toBeLessThanOrEqual(0.5);
  const contact = f.findIndex((x) => Math.abs(x.f) < 0.5 && x.d < 0.999);
  const after = contact >= 0 ? f.slice(contact) : f.slice(-5);
  expect(Math.max(...after.map((x) => x.d))).toBeLessThanOrEqual(1.0001);
  const last = f[f.length - 1];
  expect(last?.a).toBeCloseTo(1, 3);
  expect(last?.d).toBeCloseTo(1, 3);
});

test('the quote sheet settles on open without crossing it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the sheet is ≤900px');
  await page.goto('/pricing');
  const bar = page.locator('[data-sum-toggle]');
  await bar.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const b = await bar.boundingBox();
  if (!b) throw new Error('no bar');
  const cdp = await page.context().newCDPSession(page);
  const x = b.x + b.width / 2;
  let y = b.y + 30;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 0; i < 12; i++) {
    y -= 30;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await page.waitForTimeout(8);
  }
  const s = sample(page, '[data-sum]', 700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const f = await s;
  await expect(bar).toHaveAttribute('aria-expanded', 'true');
  // open is translateY(0): the settle approaches it from below and never goes past (negative)
  expect(Math.min(...f.map((x) => x.f))).toBeGreaterThanOrEqual(-0.5);
});

test('the accordion body opacity never exceeds 1', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the accordion is ≥1024px');
  await page.goto('/');
  await page.locator('#for').scrollIntoViewIfNeeded();
  const ops = page.evaluate(
    () =>
      new Promise<number[]>((res) => {
        const el = document.querySelector('#whoa-panel-2 .who-body');
        const out: number[] = [];
        const t0 = performance.now();
        const tick = () => {
          if (el) out.push(parseFloat(getComputedStyle(el).opacity));
          if (performance.now() - t0 < 600) requestAnimationFrame(tick);
          else res(out);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.locator('#whoa-tab-2').click();
  expect(Math.max(...(await ops))).toBeLessThanOrEqual(1);
});
