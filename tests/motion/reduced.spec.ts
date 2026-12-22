/**
 * MP §11 reduced.spec (prefers-reduced-motion: reduce): no motion bundle, nothing animating,
 * no will-change, the exploded view at its end state, the before/after at 50, pulse() as a
 * static outline without a ring node, and the image accordion switching widths at once.
 */
import { test, expect } from '@playwright/test';
import { PAGES } from './helpers';

test.use({ reducedMotion: 'reduce' });

for (const path of PAGES) {
  test(`nothing moves on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('load');
    await page.waitForTimeout(50);
    const r = await page.evaluate(() => ({
      motion: document.documentElement.classList.contains('motion'),
      running: document
        .getAnimations()
        .filter((a) => a.playState === 'running')
        // motion.css sets every duration to 1ms under reduce: that instant is not motion
        .filter((a) => Number(a.effect?.getComputedTiming().duration ?? 0) > 1)
        .map((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target as Element | null;
          const name =
            (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? 'waapi';
          return `${t?.tagName.toLowerCase() ?? '?'}.${t?.className.toString().slice(0, 30) ?? ''} ${name}`;
        }),
      willChange: [...document.querySelectorAll('*')].filter(
        (e) => getComputedStyle(e).willChange !== 'auto',
      ).length,
      triggers:
        (
          window as unknown as { ScrollTrigger?: { getAll: () => unknown[] } }
        ).ScrollTrigger?.getAll().length ?? 0,
      gsap: 'gsap' in window,
    }));
    expect(r.motion).toBe(false);
    expect(r.running).toEqual([]);
    expect(r.willChange).toBe(0);
    expect(r.triggers).toBe(0);
    expect(r.gsap).toBe(false);
  });
}

test('the exploded view sits at its end state', async ({ page, browser }) => {
  const boxes = async (p: typeof page) =>
    p.$$eval('[data-xv-sheet]', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  await page.goto('/');
  await page.locator('[data-exploded]').scrollIntoViewIfNeeded();
  const vp = page.viewportSize();
  const ctx = await browser.newContext({
    javaScriptEnabled: false,
    ...(vp ? { viewport: vp } : {}),
  });
  const nojs = await ctx.newPage();
  await nojs.goto('/');
  await nojs.locator('[data-exploded]').scrollIntoViewIfNeeded();
  const rel = (b: number[]) => b.map((y) => y - (b[0] ?? 0));
  expect(rel(await boxes(page))).toEqual(rel(await boxes(nojs)));
  await ctx.close();
});

test('the before/after rests at 50 with no sweep', async ({ page }) => {
  await page.goto('/work/smile-dental');
  const h = page.locator('[data-ba-handle]');
  await h.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await expect(h).toHaveAttribute('aria-valuenow', '50');
});

test('pulse() is a static outline without a ring node', async ({ page }) => {
  // a form success: the pulse every build has, with or without a business email to copy
  await page.route('**/api/audit', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
  );
  await page.goto('/free-audit');
  const f = page.locator('form[data-audit-form]');
  await f.getByLabel('Business name').fill('Smile Dental');
  await f.getByLabel('City').fill('Indore');
  await f.locator('input[name="email"]').fill('owner@example.com');
  await f.getByRole('checkbox').check();
  const b = f.locator('button[type=submit]');
  await b.click();
  await expect(b).toHaveClass(/pulse-static/);
  expect(await page.locator('.pulse-ring').count()).toBe(0);
});

test('the image accordion changes width at once', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the accordion is ≥1024px');
  await page.goto('/');
  await page.locator('#for').scrollIntoViewIfNeeded();
  await page.locator('#whoa-tab-2').click();
  const cols = await page
    .locator('[data-who]')
    .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').map(parseFloat));
  expect(Math.max(...cols)).toBe(cols[2]);
});
