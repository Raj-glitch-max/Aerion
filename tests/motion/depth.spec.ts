/**
 * MP §11 depth.spec: pointer depth on the vertical hero stays within 6.5px and 2.2°; with touch
 * or reduced motion there is no transform at all.
 */
import { test, expect, type Page } from '@playwright/test';

const read = (page: Page) =>
  page.$$eval('[data-depth-root] [data-depth]', (els) =>
    els.map((e) => {
      const m = new DOMMatrix(getComputedStyle(e).transform);
      const flat = e.hasAttribute('data-depth-flat');
      // the glow keeps its −50% centring, so measure it against that offset
      const r = e.getBoundingClientRect();
      const tx = flat ? m.m41 + r.width / 2 : m.m41;
      const ty = flat ? m.m42 + r.height / 2 : m.m42;
      const rot =
        (Math.max(
          Math.abs(Math.asin(Math.max(-1, Math.min(1, m.m13)))),
          Math.abs(Math.asin(Math.max(-1, Math.min(1, m.m23)))),
        ) *
          180) /
        Math.PI;
      // "no transform" means no depth offset: the glow's own centring is not one
      const none = flat
        ? Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5 && m.is2D
        : getComputedStyle(e).transform === 'none';
      return { tx, ty, rot, none };
    }),
  );

test('corners of the clinics hero: ≤ 6.5px, ≤ 2.2°', async ({ page, isMobile }) => {
  test.skip(isMobile, 'fine pointers ≥1024 only');
  await page.goto('/clinics');
  await page.waitForTimeout(1500);
  const root = page.locator('[data-depth-root]');
  const b = await root.boundingBox();
  if (!b) throw new Error('no root');
  for (const [x, y] of [
    [b.x + 2, b.y + 2],
    [b.x + b.width - 2, b.y + 2],
    [b.x + 2, b.y + b.height - 2],
    [b.x + b.width - 2, b.y + b.height - 2],
  ] as const) {
    await page.mouse.move(x, y, { steps: 4 });
    await page.waitForTimeout(900);
    for (const l of await read(page)) {
      expect(Math.abs(l.tx)).toBeLessThanOrEqual(6.5);
      expect(Math.abs(l.ty)).toBeLessThanOrEqual(6.5);
      expect(l.rot).toBeLessThanOrEqual(2.2);
    }
  }
});

test('touch: no transform', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch profile');
  await page.goto('/clinics');
  await page.waitForTimeout(1200);
  await page.touchscreen.tap(200, 400);
  for (const l of await read(page)) expect(l.none).toBe(true);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no transform', async ({ page }) => {
    await page.goto('/whatsapp-automation');
    await page.mouse.move(1000, 300);
    await page.waitForTimeout(800);
    for (const l of await read(page)) expect(l.none).toBe(true);
  });
});
