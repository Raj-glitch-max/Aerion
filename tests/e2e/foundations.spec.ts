import { expect, test, type Page } from '@playwright/test';

// Phase 1: tokens, type, fonts, grain, grid, bleed and the motion gate (§3–§6, §8.3).
const KS = '/dev/kitchen-sink';

const css = (page: Page, sel: string, prop: string, pseudo?: string) =>
  page.$eval(sel, (el, [p, ps]) => getComputedStyle(el, ps ?? null).getPropertyValue(p), [
    prop,
    pseudo,
  ] as const);

test.describe('type scale (§4.1)', () => {
  test('desktop 1440', async ({ page }) => {
    // static values: no reveal (SplitText detaches .sr mid-reveal; Firefox then reads '')
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(KS);
    // engines round vw sizes differently (103.667px in Firefox, 66.239998px in WebKit)
    expect(parseFloat(await css(page, '.d1', 'font-size'))).toBeCloseTo(103.68, 1); // 7.2vw of 1440
    expect(await css(page, '.d1', 'font-weight')).toBe('580');
    expect(parseFloat(await css(page, '.d1', 'letter-spacing'))).toBeCloseTo(-0.045 * 103.68, 1);
    expect(await css(page, '.d1', 'font-family')).toMatch(/^Geist/);
    expect(parseFloat(await css(page, '#type-h', 'font-size'))).toBeCloseTo(66.24, 1); // 4.6vw
    expect(await css(page, '.eb', 'font-family')).toMatch(/^"?Geist Mono"?,/);
    expect(await css(page, '.eb', 'text-transform')).toBe('uppercase');
    expect(await css(page, 'body', 'font-size')).toBe('17px');
    expect(await css(page, '.sr', 'color')).toBe('rgb(217, 64, 14)');
    expect(await css(page, '.nt .sr', 'color')).toBe('rgb(255, 90, 31)');
  });

  test('mobile 390', async ({ page }) => {
    // static values: no reveal (SplitText detaches .sr mid-reveal; Firefox then reads '')
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(KS);
    expect(await css(page, '.d1', 'font-size')).toBe('48px');
    expect(parseFloat(await css(page, '.d1', 'letter-spacing'))).toBeCloseTo(-0.028 * 48, 1);
    expect(await css(page, '#type-h', 'font-size')).toBe('36px');
    expect(await css(page, 'body', 'font-size')).toBe('16px');
  });

  test('Devanagari: tracking 0, Noto face, 1.75 body leading (§4.4)', async ({ page }) => {
    await page.goto(KS);
    const h = '[lang="mr"] h3';
    expect(await css(page, h, 'letter-spacing')).toMatch(/^(0px|normal)$/);
    expect(await css(page, h, 'font-family')).toMatch(/^"?Noto Sans Devanagari"?,/);
    const p = page.locator('[lang="hi"] p:not(.eb)');
    const lh = await p.evaluate((el) => getComputedStyle(el).lineHeight);
    const fs = await p.evaluate((el) => getComputedStyle(el).fontSize);
    expect(parseFloat(lh) / parseFloat(fs)).toBeCloseTo(1.75, 2);
  });
});

test.describe('fonts (§4.6)', () => {
  test('Geist is preloaded and used; Devanagari loads only where it renders', async ({ page }) => {
    const fonts: string[] = [];
    page.on('request', (r) => r.url().includes('/fonts/') && fonts.push(r.url()));
    await page.goto(KS);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.locator('link[rel=preload][as=font]').count()).toBe(1);
    expect(await page.evaluate(() => document.fonts.check('580 48px Geist'))).toBe(true);
    expect(fonts.some((u) => u.endsWith('geist-var.woff2'))).toBe(true);
    expect(fonts.some((u) => u.endsWith('noto-sans-devanagari-var.woff2'))).toBe(true);

    // The homepage renders मराठी / हिंदी in the bot demo, so it loads Devanagari, but never as a
    // preload: only the one Latin face is preloaded (§4.6).
    const homeFonts: string[] = [];
    page.removeAllListeners('request');
    page.on('request', (r) => r.url().includes('/fonts/') && homeFonts.push(r.url()));
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.locator('link[rel=preload][as=font]').count()).toBe(1);
    // Firefox serves the face from its cache on this second navigation without a request event,
    // so read the face's own status
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].some(
            (f) => /Noto Sans Devanagari/.test(f.family) && f.status === 'loaded',
          ),
        ),
      )
      .toBe(true);
  });
});

test.describe('paper grain (§6.2)', () => {
  test('on at ≥768px, off below', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(KS);
    // under the night scrub (html.scrub, set once the motion bundle runs) the grain moves to
    // body::before so it can fade. Let the bundle settle, then read the layer in one pass.
    await expect(page.locator('html')).toHaveClass(/motion-ready/);
    const grain = await page.evaluate(() => {
      const scrub = document.documentElement.classList.contains('scrub');
      const cs = getComputedStyle(document.body, scrub ? '::before' : null);
      return { scrub, image: cs.backgroundImage, size: cs.backgroundSize };
    });
    expect(grain.image, JSON.stringify(grain)).toContain('/textures/paper-grain.png');
    expect(grain.size).toBe('192px 192px');
    await page.setViewportSize({ width: 767, height: 900 });
    expect(await css(page, 'body', 'background-image')).toBe('none');
  });

  test('off under Save-Data', async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(KS);
    await expect(page.locator('html')).toHaveClass(/save-data/);
    expect(await css(page, 'body', 'background-image')).toBe('none');
  });
});

test.describe('grid (§5)', () => {
  test('desktop: 12 columns, .mb hidden, bleed reaches the viewport edge', async ({ page }) => {
    for (const width of [1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(KS);
      await expect(page.locator('.ks-vis .dk')).toBeVisible();
      await expect(page.locator('.ks-vis .mb')).toBeHidden();
      const right = await page.$eval('.ks-bleed', (el) => el.getBoundingClientRect().right);
      const vw = await page.evaluate(() => document.documentElement.clientWidth);
      expect(Math.round(right)).toBe(vw);
      const w = await page.$eval('.ks-head .w', (el) => el.getBoundingClientRect().width);
      expect(w).toBeLessThanOrEqual(1432);
    }
  });

  test('≤900px: every .g12 child spans the row, .dk hidden, no bleed', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(KS);
    await expect(page.locator('.ks-vis .dk')).toBeHidden();
    await expect(page.locator('.ks-vis .mb')).toBeVisible();
    // Layout width (offsetWidth), not the painted box: a below-the-fold reveal element waits at
    // its 0.985 start scale, which getBoundingClientRect includes (the D-074 flake)
    await expect
      .poll(
        async () =>
          new Set(
            await page.$$eval('.ks-split > div', (els) =>
              els.map((e) => (e as HTMLElement).offsetWidth),
            ),
          ).size,
      )
      .toBe(1);
    await expect.poll(() => css(page, '.ks-bleed', 'margin-right')).toBe('0px');
  });
});

test.describe('motion gate (§8.3)', () => {
  const ruleScale = (page: Page) => css(page, '#colour .idx-rule', 'transform');

  test('motion allowed: html.js.motion, hairline pre-state, safety net clears it at 3s', async ({
    page,
  }) => {
    // Block the motion bundle so nothing calls __motionReady(): the safety net must fire.
    await page.route(/\/_astro\/.*\.js$/, (r) => r.abort());
    await page.goto(KS);
    await expect(page.locator('html')).toHaveClass(/\bjs\b/);
    await expect(page.locator('html')).toHaveClass(/\bmotion\b/);
    expect(await ruleScale(page)).toBe('matrix(0, 0, 0, 1, 0, 0)');
    await expect(page.locator('html')).not.toHaveClass(/\bmotion\b/, { timeout: 4500 });
    expect(await ruleScale(page)).toBe('none');
  });

  test('the motion bundle clears the safety net (§8.3, D-017)', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('html')).toHaveClass(/\bmotion-ready\b/);
    await page.waitForTimeout(3500);
    await expect(page.locator('html')).toHaveClass(/\bmotion\b/);
  });

  test('__motionReady() cancels the safety net', async ({ page }) => {
    await page.addInitScript(() =>
      document.addEventListener('DOMContentLoaded', () =>
        (window as Window & { __motionReady?: () => void }).__motionReady?.(),
      ),
    );
    await page.goto(KS);
    await page.waitForTimeout(3500);
    await expect(page.locator('html')).toHaveClass(/\bmotion\b/);
  });

  test('reduced motion: no html.motion, nothing hidden', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(KS);
    await expect(page.locator('html')).toHaveClass(/\bjs\b/);
    await expect(page.locator('html')).not.toHaveClass(/\bmotion\b/);
    expect(await ruleScale(page)).toBe('none');
    await ctx.close();
  });

  test('no JS: no classes, nothing hidden', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(KS);
    expect(await page.getAttribute('html', 'class')).toBeNull();
    expect(await ruleScale(page)).toBe('none');
    await expect(page.locator('#gate-state')).toHaveText('no JS: everything visible');
    await ctx.close();
  });
});

test.describe('kitchen sink', () => {
  test('noindex, one H1, numbers in en-IN grouping (§4.5)', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('#num-a')).toHaveText('21,999');
    await expect(page.locator('#num-b')).toHaveText('1,00,000');
  });

  test('skip link is the first tab stop and moves focus to main', async ({ page }) => {
    await page.goto(KS);
    await page.keyboard.press('Tab');
    const skip = page.locator('a.skip');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });
});
