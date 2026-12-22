import { expect, test, type Page } from '@playwright/test';

// Phase 3: motion core (§8.1–§8.9, §8.15, §8.18–§8.20).
const KS = '/dev/kitchen-sink';
const PAGES = [
  '/',
  '/clinics',
  '/coaching-institutes',
  '/whatsapp-automation',
  '/work',
  '/work/smile-dental',
  '/free-audit',
  '/about',
  '/careers',
  '/careers/open-application',
  '/contact',
  '/404',
  '/privacy',
  KS,
];
const desktopOnly = () => test.skip(!test.info().project.name.endsWith('desktop'), 'desktop only');

const ready = async (page: Page) =>
  expect(page.locator('html')).toHaveClass(/motion-ready/, { timeout: 5000 });

/** Scroll the whole page in viewport-sized steps, letting triggers fire, then return. */
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const step = Math.round(innerHeight * 0.6);
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await frame();
      await new Promise((r) => setTimeout(r, 60));
    }
  });
  await page.waitForTimeout(2000);
}

/** Every reveal target ends visible and untransformed; no split lines or rule layers left. */
async function nothingHidden(page: Page) {
  return page.evaluate(() => {
    const bad: string[] = [];
    const sel = '[data-reveal], [data-split], .idx-rule, .ft-word';
    document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
      const cs = getComputedStyle(el);
      const t = cs.transform;
      const identity = t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';
      // the footer wordmark is designed at opacity .06; only its transform matters
      const minOp = el.classList.contains('ft-word') ? 0.06 : 1;
      if (Number(cs.opacity) < minOp || !identity || cs.visibility === 'hidden')
        bad.push(`${el.tagName}.${el.className} op=${cs.opacity} tf=${t}`);
    });
    if (document.querySelector('.ln-line')) bad.push('split lines not reverted');
    if (document.querySelector('.cr-layer')) bad.push('compartment rule layer left behind');
    return bad;
  });
}

for (const path of PAGES) {
  test(`smoke ${path}: scroll the page, nothing ends hidden (§8.1 rule 4)`, async ({ page }) => {
    await page.goto(path);
    await ready(page);
    await scrollThrough(page);
    expect(await nothingHidden(page)).toEqual([]);
  });
}

test('reduced motion: the motion bundle never loads, everything visible at once', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const scripts: string[] = [];
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
  await page.goto(KS);
  await page.waitForTimeout(1500);
  const cls = (await page.getAttribute('html', 'class')) ?? '';
  expect(cls).not.toMatch(/motion|lenis|scrub/);
  expect(await nothingHidden(page)).toEqual([]);
  await expect(page.locator('[data-counter]')).toHaveText('41%');
  const sizes = await Promise.all(
    scripts.map((u) => page.request.get(u).then((r) => r.body().then((b) => b.length))),
  );
  // GSAP + Lenis are well over 60KB raw; nothing that large may load here
  expect(Math.max(0, ...sizes)).toBeLessThan(60_000);
  await ctx.close();
});

test('no JS: nothing hidden', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(KS);
  expect(await nothingHidden(page)).toEqual([]);
  await ctx.close();
});

test('Lenis: on with a fine pointer, off on touch (§8.4, §8.20)', async ({ page }) => {
  await page.goto(KS);
  await ready(page);
  const isDesktop = test.info().project.name.endsWith('desktop');
  if (isDesktop) await expect(page.locator('html')).toHaveClass(/\blenis\b/);
  else await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
});

test('Lenis: off below the capability line, native scroll (D-110)', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }),
  );
  await page.goto(KS);
  await ready(page);
  await expect(page.locator('html')).toHaveClass(/\bmotion\b/);
  await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
});

test('Lenis stops while the mega panel is open (§8.4)', async ({ page }) => {
  desktopOnly();
  await page.goto(KS);
  await ready(page);
  await page.locator('[data-mega-trigger]').click();
  await expect(page.locator('html')).toHaveClass(/lenis-stopped/);
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).not.toHaveClass(/lenis-stopped/);
});

test('anchor links scroll, focus the target and update the hash (§8.4)', async ({ page }) => {
  await page.goto(KS);
  await ready(page);
  await page.getByRole('link', { name: 'See how it works' }).click();
  await expect(page.locator('#buttons')).toBeFocused();
  expect(new URL(page.url()).hash).toBe('#buttons');
  await expect
    .poll(() =>
      page.locator('#buttons').evaluate((el) => Math.round(el.getBoundingClientRect().top)),
    )
    .toBeLessThan(200);
});

test('night scrub: variables follow the boundary; nav turns night (§8.9)', async ({ page }) => {
  await page.goto(KS);
  await ready(page);
  // D-109: t on html[data-night-t]; the colours on the live surfaces and the body background
  const v = (name: string) =>
    page.evaluate(
      (n) =>
        n === '--night-t'
          ? (document.documentElement.dataset['nightT'] ?? '')
          : n === '--bg'
            ? getComputedStyle(document.body).backgroundColor
            : (document.querySelector<HTMLElement>('.sc-live')?.style.getPropertyValue(n).trim() ??
              ''),
      name,
    );
  await expect(page.locator('html')).toHaveClass(/\bscrub\b/);
  expect(await v('--night-t')).toBe('0');
  // put the night section's top at the top of the viewport: past the 30% end, t = 1
  await page.evaluate(() => {
    const el = document.getElementById('mocks');
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 10);
  });
  await expect.poll(() => v('--night-t')).toBe('1');
  expect(await v('--bg')).toMatch(/#0a0b0d|10,\s*11,\s*13/i);
  await expect(page.locator('[data-nav]')).toHaveClass(/night/);
  // halfway through the paper → night boundary: t ≈ .5
  await page.evaluate(() => {
    const el = document.getElementById('mocks');
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.5);
  });
  // poll the whole band: "> .3" alone was already true from the previous position (t = 1)
  await expect
    .poll(async () => {
      const t = Number(await v('--night-t'));
      return t > 0.3 && t < 0.7;
    })
    .toBe(true);
});

test('night scrub: no heading in the reading position mid-scrub (§8.9.7)', async ({ page }) => {
  desktopOnly();
  // ~330 scroll steps × 2 frames on the full homepage: a harness timeout, not a budget
  test.setTimeout(120_000);
  await page.goto('/');
  await ready(page);
  const offenders = await page.evaluate(async () => {
    const out: string[] = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let y = 0; y <= document.documentElement.scrollHeight; y += 40) {
      window.scrollTo(0, y);
      await frame();
      const t = Number(document.documentElement.dataset['nightT']);
      if (t <= 0.3 || t >= 0.7) continue;
      document.querySelectorAll('main h1, main h2').forEach((h) => {
        const r = h.getBoundingClientRect();
        const c = r.top + r.height / 2;
        if (c > innerHeight / 3 && c < (innerHeight * 2) / 3)
          out.push(`${h.id || h.textContent} @${y}`);
      });
    }
    return out;
  });
  expect(offenders).toEqual([]);
});

test('reduced motion: night sections keep class colours, no scrub (§8.19)', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(KS);
  await expect(page.locator('html')).not.toHaveClass(/scrub/);
  const bg = await page.locator('#mocks').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe('rgb(10, 11, 13)');
  await ctx.close();
});

test('counter tweens to its final value on entry (§8.8)', async ({ page }) => {
  await page.goto(KS);
  await ready(page);
  await page.locator('[data-counter]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-counter]')).toHaveText('41%', { timeout: 4000 });
});

test('headings reveal and revert to plain text (§8.5)', async ({ page }) => {
  await page.goto(KS);
  await ready(page);
  await page.locator('#btn-h').scrollIntoViewIfNeeded();
  await expect(page.locator('#btn-h .ln-line')).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator('#btn-h')).toHaveText('Buttons, links, chips, tags');
});

test('magnetic primary button follows the pointer, capped at 6px (§7.5)', async ({ page }) => {
  desktopOnly();
  await page.goto(KS);
  await ready(page);
  const btn = page.locator('#buttons [data-magnetic]').first();
  await btn.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  const box = await btn.boundingBox();
  if (!box) throw new Error('no box');
  await page.mouse.move(box.x + box.width + 20, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(600);
  const tr = await btn.evaluate((el) => el.style.translate);
  const [x = 0, y = 0] = tr.split(' ').map((s) => parseFloat(s));
  expect(x).toBeGreaterThan(2);
  expect(Math.abs(x)).toBeLessThanOrEqual(6);
  expect(Math.abs(y)).toBeLessThanOrEqual(6);
  await page.mouse.move(10, 10);
  await expect.poll(() => btn.evaluate((el) => el.style.translate)).toMatch(/^(0px( 0px)?)?$/);
});

test('buttons inside forms are never magnetic', async ({ page }) => {
  await page.goto(KS);
  expect(await page.locator('form [data-magnetic]').count()).toBe(0);
});

test('view transitions are declared, with logo and nav held in place (§8.15)', async ({ page }) => {
  await page.goto(KS);
  const found = await page.evaluate(() => {
    const texts: string[] = [];
    for (const sheet of document.styleSheets) {
      try {
        for (const r of sheet.cssRules) texts.push(r.cssText);
      } catch {
        /* cross-origin */
      }
    }
    const all = texts.join('\n');
    return {
      vt: /@view-transition/.test(all),
      logo: getComputedStyle(document.querySelector('.nav .lockup') as Element).viewTransitionName,
      nav: getComputedStyle(document.querySelector('.nav') as Element).viewTransitionName,
    };
  });
  expect(found).toEqual({ vt: true, logo: 'logo', nav: 'nav' });
});
