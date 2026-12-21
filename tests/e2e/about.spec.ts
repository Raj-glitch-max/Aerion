import { test, expect } from '@playwright/test';
import about from '../../content/about.json' with { type: 'json' };
import founders from '../../content/founders.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };

// Phase 10c (V2): /about from about.json and founders.json (§14.5, §10.5; FA §1.1, §4).
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();

test('5 sections in order with their headings (§14.5)', async ({ page }) => {
  await page.goto('/about');
  await expect(page).toHaveTitle('About — AERION');
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual([1, 2, 3, 4, 5].map((n) => `0${n} / 05`));
  await expect(page.locator('h1')).toHaveText('We help businesses get found.');
  expect((await page.locator('.ab-story p').allTextContents()).map(norm)).toEqual(about.hero.paras);
  expect((await page.locator('.ab-pr-t').allTextContents()).map(norm)).toEqual(
    about.values.items.map(([t]) => t),
  );
  await expect(page.locator('#founders')).toHaveClass(/paper2/);
  await expect(page.locator('#ab-fd-h')).toHaveText('Two founders. No middlemen.');
  await expect(page.locator('.ab-founder')).toHaveCount(2);
  await expect(page.locator('.tl-step')).toHaveCount(4);
  for (const h of await page.locator('.tl-step h3').allTextContents()) expect(norm(h)).not.toBe('');
  await expect(page.locator('#where')).toHaveClass(/nt/);
  await expect(page.locator('#ab-where-h')).toHaveText('Across India.');
});

test('founders: portrait or initials tile, name, role, full bio, leads (FA §1.1)', async ({
  page,
}) => {
  await page.goto('/about');
  const cards = page.locator('.ab-founder');
  for (const [i, f] of founders.founders.entries()) {
    const c = cards.nth(i);
    await expect(c.locator('h3')).toHaveText(f.name);
    await expect(c.locator('.ab-role')).toHaveText(f.monoRole);
    await expect(c.locator('.ab-founder-t > p')).toHaveText(f.bio);
    expect((await c.locator('.ab-leads li').allTextContents()).map(norm)).toEqual(f.leads);
    const port = c.locator('.ab-port');
    const box = (await port.boundingBox()) ?? { width: 0, height: 0 };
    expect(Math.round(box.width)).toBe(220);
    expect(Math.round((box.height / box.width) * 100) / 100).toBe(1.25);
    // no photo supplied yet: the initials tile, never a broken image
    if ((await port.locator('img').count()) === 0) {
      await expect(port).toHaveClass(/fp-tile/);
      await expect(port.locator('.fp-init')).toHaveText(f.initials);
      await expect(port.locator('.fp-init')).toHaveAttribute('aria-label', f.photoAlt);
    }
  }
  await expect(page.locator('.ab-founder a')).toHaveCount(0); // no LinkedIn or GitHub (FA §3)
  expect((await page.locator('.ab-split dd').allTextContents()).map(norm)).toEqual([
    founders.split.pranav,
    founders.split.raj,
    founders.split.together,
  ]);
});

test('where we work: India, abstract scene with no labels, status, sign-off (§10.5)', async ({
  page,
}) => {
  await page.goto('/about');
  const where = page.locator('#where');
  await expect(where.getByRole('img', { name: /Abstract aerial illustration/ })).toBeVisible();
  await expect(where.locator('svg text')).toHaveCount(0);
  await expect(where).toContainText(site.areaServed);
  await expect(page.locator('.ab-status')).toHaveText('Founder-run, not yet incorporated.');
  await expect(page.locator('.ab-sign')).toHaveText(site.signoff);
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('Person JSON-LD for both founders (§18)', async ({ page }) => {
  await page.goto('/about');
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
    (t) => JSON.parse(t) as { '@type': string; name?: string },
  );
  expect(ld.filter((x) => x['@type'] === 'Person').map((x) => x.name)).toEqual(
    founders.founders.map((f) => f.name),
  );
});

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/about');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
