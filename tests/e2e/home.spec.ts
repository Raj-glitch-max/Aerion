import { test, expect } from '@playwright/test';
import founders from '../../content/founders.json' with { type: 'json' };
import home from '../../content/home.json' with { type: 'json' };
import { contactEmail, mailtoHref } from '../../src/lib/emails';

// §12 homepage, static. The animated parts are checked here in their no-motion state only.
test.describe('homepage structure', () => {
  test.use({ reducedMotion: 'reduce' });

  test('13 section indexes in order, one h1, ids for every anchor', async ({ page }) => {
    await page.goto('/');
    const idx = await page
      .locator('.idx > span:first-of-type, .idx > span:first-child')
      .allTextContents();
    const nums = idx.map((t) => t.trim()).filter((t) => /^\d\d \/ 13$/.test(t));
    expect(nums).toEqual(
      Array.from({ length: 13 }, (_, i) => `${String(i + 1).padStart(2, '0')} / 13`),
    );
    await expect(page.locator('h1')).toHaveCount(1);
    for (const id of [
      'top',
      'problem',
      'story',
      'setup',
      'for',
      'demo',
      'how',
      'work',
      'founders',
      'faq',
      'audit',
    ]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    // every in-page link resolves
    const hashes = await page
      .locator('a[href^="#"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const h of new Set(hashes)) {
      if (h && h !== '#') await expect(page.locator(h), h).toHaveCount(1);
    }
  });

  test('copy comes from home.json', async ({ page }) => {
    await page.goto('/');
    for (const m of home.MQ) await expect(page.locator('.mq-set').first()).toContainText(m);
    for (const [, , t] of home.STEPS) await expect(page.locator('#story')).toContainText(t ?? '');
    for (const t of home.TABS) await expect(page.locator('#for')).toContainText(t.name);
    for (const w of home.WORK) await expect(page.locator('#work')).toContainText(w.title);
    for (const [q] of home.FAQ) await expect(page.locator('#faq')).toContainText(q ?? '');
  });

  test('honesty labels stay; removed claims and metrics are gone (FA §3, §4)', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#work .tag')).toHaveCount(home.WORK.length);
    await expect(page.locator('#work')).not.toContainText(/LIGHTHOUSE|LCP|CLS/);
    await expect(page.locator('#setup')).toContainText('All numbers are sample');
    await expect(page.locator('#demo')).toContainText('CONCEPT');
    // founders from founders.json, line verbatim
    for (const f of founders.founders) {
      await expect(page.locator('#founders')).toContainText(f.name);
      await expect(page.locator('#founders')).toContainText(f.monoRole);
      await expect(page.locator('#founders')).toContainText(f.short);
    }
    await expect(page.locator('#founders')).toContainText(
      'You deal with the founders directly. Not a call centre, not a reseller.',
    );
    await expect(page.locator('#founders a')).toHaveCount(0);
    // Problem: no statistic, three equal compartments
    await expect(page.locator('#problem')).not.toContainText(/41|73,568/);
    await expect(page.locator('#problem .h-prow')).toHaveCount(3);
    await expect(page.locator('.h-coords')).toHaveText('ILLUSTRATIVE VIEW');
    // hero and demo buttons (FA §4)
    await expect(page.locator('.h-btns').first().locator('a')).toHaveText([
      /Get a free audit/,
      'See how it works',
    ]);
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/Pvt\.? Ltd|LLP|Chat on WhatsApp|Book a call/);
  });

  test('the final CTA form asks for an email; no city default (FA §4)', async ({ page }) => {
    await page.goto('/');
    const f = page.locator('form[data-audit-form]');
    await expect(f.locator('input[name="email"]')).toHaveAttribute('type', 'email');
    await expect(f.locator('input[name="city"]')).toHaveValue('');
    await expect(f.locator('input[type="tel"]')).toHaveCount(0);
    // Release 2 §5.1: the business email once it is set, until then the contact form
    await expect(page.locator('#audit .h-talk a')).toHaveAttribute(
      'href',
      contactEmail ? mailtoHref(contactEmail) : '/contact',
    );
  });

  test('who-it-is-for tabs swap the browser mock', async ({ page }) => {
    await page.goto('/');
    const tab1 = home.TABS[1] ?? { name: '', h: '' };
    // by width, not isMobile (Firefox has no mobile emulation)
    if ((page.viewportSize()?.width ?? 1440) >= 1024) {
      // ≥1024: the MP §6.3 image accordion (WHO_STYLE "accordion")
      await page.locator('#whoa-tab-1').click();
      await expect(page.locator('[data-who]')).toHaveAttribute('data-active', '1');
      await expect(page.locator('#whoa-panel-1')).toContainText(tab1.h);
      await expect(page.locator('#whoa-panel-1 .who-body')).toBeVisible();
      await expect(page.locator('#whoa-panel-0 .who-body')).toBeHidden();
      return;
    }
    const mocks = page.locator('[data-who-mock]');
    await expect(mocks.nth(0)).toBeVisible();
    await page.getByRole('tab', { name: tab1.name }).click();
    await expect(mocks.nth(1)).toBeVisible();
    await expect(mocks.nth(0)).toBeHidden();
    await expect(page.locator('#who-panel-1')).toContainText(tab1.h);
  });

  test('setup preview toggle switches the browser to mobile width', async ({ page }) => {
    await page.goto('/');
    await page.locator('#setup').scrollIntoViewIfNeeded();
    await page.locator('#setup').getByRole('button', { name: 'Mobile' }).click();
    await expect(page.locator('#setup-browser')).toHaveClass(/is-mobile/);
  });

  test('FAQPage JSON-LD lists every question', async ({ page }) => {
    await page.goto('/');
    const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
    const faq = raw.map((r) => JSON.parse(r)).find((j) => j['@type'] === 'FAQPage');
    expect(faq.mainEntity).toHaveLength(home.FAQ.length);
  });

  test('audit form validates before submitting', async ({ page }) => {
    await page.goto('/');
    const form = page.locator('form[data-audit-form]');
    await form.getByRole('button', { name: /Get my free audit/ }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
  });
});

test.describe('homepage mobile', () => {
  test('hero h1, both buttons and the microline sit above the fold at 390×844', async ({
    page,
  }, info) => {
    test.skip(!info.project.name.endsWith('mobile'), 'mobile only');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    for (const loc of [
      page.locator('h1'),
      page.locator('.h-btns a').nth(0),
      page.locator('.h-btns a').nth(1),
      page.locator('.h-micro'),
    ]) {
      const b = (await loc.boundingBox()) ?? { y: 9999, height: 0 };
      expect(b.y + b.height).toBeLessThanOrEqual(844);
    }
  });

  test('no horizontal overflow at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(360);
  });

  test('no horizontal overflow at 1440 either', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      1440,
    );
  });

  test('without JS the story track and all content render', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('.story-track')).toBeVisible();
    await expect(page.locator('.story-card')).toHaveCount(home.STEPS.length);
    await expect(page.locator('#audit form')).toBeVisible();
    await ctx.close();
  });
});

// §10.1, §15: the three labels of the phone maquette
test('hero labels on phones stay apart, on screen and next to their beacons', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'the phone maquette');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const width of [320, 375, 430, 600, 767]) {
    await page.setViewportSize({ width, height: 844 });
    const boxes = await page.locator('.mq-label').evaluateAll((els) =>
      els.map((e) => {
        const { left, right, top, bottom } = e.getBoundingClientRect();
        return { text: e.textContent?.trim(), left, right, top, bottom };
      }),
    );
    expect(boxes).toHaveLength(3);
    for (const [i, a] of boxes.entries()) {
      expect(a.left, `${a.text} at ${width}`).toBeGreaterThanOrEqual(0);
      expect(a.right, `${a.text} at ${width}`).toBeLessThanOrEqual(width);
      for (const b of boxes.slice(i + 1)) {
        const apart =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `${a.text} and ${b.text} at ${width}`).toBe(true);
      }
    }
  }
});

// D-154: phones and tablets show a drawing or a picture; its beacons light up one after another
test('the hero lights up its labels in turn, and its button stops it', async ({ page }) => {
  // the desktop project looks at the tablet's still picture; hero3d.spec.ts at the live scene
  if (test.info().project.name === 'desktop')
    await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  const button = page.locator('[data-hero-pause]');
  await button.scrollIntoViewIfNeeded();
  const lit = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.is-lit')]
        .filter((e) => e.checkVisibility())
        .map((e) => e.textContent?.trim().split(' ')[0])
        .join(),
    );
  for (const name of ['CLINIC', 'COACHING', 'PHYSIO'])
    await expect.poll(lit, { timeout: 12_000, intervals: [100] }).toBe(name);

  await expect(button).toHaveAccessibleName('Pause the animation');
  await button.click();
  await expect(button).toHaveAccessibleName('Play the animation');
  expect(await lit()).toBe('');
  // longer than one beacon takes to follow another
  await page.waitForTimeout(3000);
  expect(await lit()).toBe('');
  await button.click();
  await expect(button).toHaveAccessibleName('Pause the animation');
  await expect.poll(lit, { timeout: 5000, intervals: [100] }).not.toBe('');
});

test('without JavaScript or motion the hero stands still and shows no button', async ({
  browser,
}) => {
  for (const options of [{ javaScriptEnabled: false }, { reducedMotion: 'reduce' as const }]) {
    const ctx = await browser.newContext(options);
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('.h-hero-host')).toBeVisible();
    await expect(page.locator('[data-hero-pause]')).toBeHidden();
    await ctx.close();
  }
});

test('the promises keep their distance from the row of businesses (§12.2)', async ({ page }) => {
  await page.goto('/');
  const gap = await page.evaluate(() => {
    const row = document.querySelector('[data-marquee]')?.getBoundingClientRect();
    const box = document.querySelector('.h-promises')?.getBoundingClientRect();
    return row && box ? Math.round(box.top - row.bottom) : null;
  });
  expect(gap).toBe(32);
});

// §9.11 / §10.1 hero poster markup and the phone SVG (the WebGL checks live in hero3d.spec.ts)
test('poster markup: high priority, sized, AVIF/WebP sources (§9.11)', async ({ page }) => {
  await page.goto('/');
  const img = page.locator('.maq-poster img');
  await expect(img).toHaveAttribute('fetchpriority', 'high');
  await expect(img).toHaveAttribute('width', '1600');
  await expect(img).toHaveAttribute('height', '1300');
  await expect(page.locator('.maq-poster source[type="image/avif"]')).toHaveAttribute(
    'srcset',
    /1024w.*1600w/,
  );
});

test('without a graphics card the picture stays and the 3D code never loads (D-154)', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'desktop', 'this browser draws WebGL in software');
  const scripts: string[] = [];
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
  await page.goto('/');
  await page.waitForFunction(() => '__hero' in window);
  await page.waitForTimeout(2500);
  await expect(page.locator('.maq')).toHaveAttribute('data-mode', 'poster');
  await expect(page.locator('.maq canvas')).toHaveCount(0);
  await expect(page.locator('.maq-poster img')).toBeVisible();
  expect(scripts.some((u) => u.includes('maquette'))).toBe(false);
});

test('phones get the SVG and never download the poster (§10.1)', async ({ page }, info) => {
  test.skip(!info.project.name.endsWith('mobile'), 'mobile only');
  const imgs: string[] = [];
  page.on('request', (r) => r.url().includes('maquette-poster') && imgs.push(r.url()));
  await page.goto('/');
  await page.waitForTimeout(1500);
  await expect(page.locator('.h-maq svg')).toBeVisible();
  await expect(page.locator('.maq')).toBeHidden();
  expect(imgs).toEqual([]);
  expect(
    await page.evaluate(
      () => (window as unknown as { __hero?: { mode: string } }).__hero?.mode ?? 'svg',
    ),
  ).toBe('svg');
});
