import { test, expect, type Page } from '@playwright/test';
import work from '../../content/work.json' with { type: 'json' };

// Phase 10a: /work and /work/[slug] (§14.3, §8.11).
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const SLUGS = ['smile-dental', 'name-classes', 'align-physio', 'whatsapp-smile-dental'];
const visibleCards = (page: Page) => page.locator('[data-work-list] > li:visible');

test('/work: 3 sections, filters with counts, every project card (§14.3)', async ({ page }) => {
  await page.goto('/work');
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual(['01 / 03', '02 / 03', '03 / 03']);
  await expect(page.locator('h1')).toHaveText(/Work, measured\./);
  const chips = page.locator('[data-work-filters] [data-filter]');
  await expect(chips).toHaveCount(work.FILTERS.length);
  const counts = (await chips.allTextContents()).map(norm);
  expect(counts).toEqual(['All 4', 'Clinics 2', 'Coaching 1', 'Restaurants 0', 'Automation 1']);
  await expect(chips.nth(3)).toHaveAttribute('aria-disabled', 'true');
  await expect(visibleCards(page)).toHaveCount(4);
  for (const p of work.PROJECTS) await expect(page.getByText(p.hero).first()).toBeAttached();
  const hrefs = await page
    .locator('.wk-link')
    .evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  expect(hrefs).toEqual(SLUGS.map((s) => `/work/${s}`));
  // concept labels and placeholder metrics stay (§19, no fake proof)
  await expect(page.getByText('CONCEPT PROJECT')).toHaveCount(4);
  await expect(page.getByText('LIGHTHOUSE [—] · LCP [—]s · CLS [—]').first()).toBeVisible();
});

for (const reduced of [false, true]) {
  test(`/work filters: URL state, event, empty state (${reduced ? 'reduced' : 'motion'})`, async ({
    page,
  }) => {
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/work');
    const chip = (k: string) => page.locator(`[data-filter="${k}"]`);
    await chip('clinics').click();
    await expect(chip('clinics')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip('all')).toHaveAttribute('aria-pressed', 'false');
    await expect(visibleCards(page)).toHaveCount(2);
    await expect(page).toHaveURL(/\?f=clinics$/);
    await expect(page.locator('[data-work-live]')).toHaveText('2 projects shown.');
    expect(await events(page)).toContainEqual({
      name: 'work_filter',
      props: { filter: 'clinics' },
    });
    // the remaining cards end fully visible
    await expect
      .poll(() =>
        visibleCards(page).evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity)),
      )
      .toEqual(['1', '1']);

    // aria-disabled stays operable (§7.7): it leads to the empty state, so force past Playwright's check
    await chip('restaurants').click({ force: true });
    await expect(visibleCards(page)).toHaveCount(0);
    const empty = page.locator('[data-work-empty]');
    await expect(empty).toBeVisible();
    await expect(empty).toContainText('No restaurant builds yet. Yours could be the first.');
    await expect(empty.getByRole('link')).toHaveAttribute('href', '/contact?topic=restaurants');

    await chip('all').click();
    await expect(visibleCards(page)).toHaveCount(4);
    await expect(empty).toBeHidden();
    await expect(page).toHaveURL(/\/work$/);
  });
}

test('/work?f=automation opens filtered; keyboard toggles filters', async ({ page }) => {
  await page.goto('/work?f=automation');
  await expect(visibleCards(page)).toHaveCount(1);
  await expect(page.locator('[data-filter="automation"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-filter="coaching"]').focus();
  await page.keyboard.press('Enter');
  await expect(visibleCards(page)).toHaveCount(1);
  await expect(visibleCards(page)).toContainText('[Name] Classes');
});

test('/work without JS: every card shows, filters inert', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/work?f=clinics');
  await expect(page.locator('[data-work-list] > li')).toHaveCount(4);
  for (const li of await page.locator('[data-work-list] > li').all())
    await expect(li).toBeVisible();
  await ctx.close();
});

test('/work card hover scrolls the concept page (fine pointer)', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'fine pointer only');
  await page.goto('/work');
  const card = page.locator('.wk-card').first();
  await card.scrollIntoViewIfNeeded();
  await card.locator('.cs-frame').hover();
  await expect
    .poll(() =>
      card
        .locator('[data-card-site]')
        .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42),
    )
    .toBeLessThan(-20);
});

test('case study: header, honesty line, sections, stack, prev/next (§14.3)', async ({ page }) => {
  await page.goto('/work/smile-dental');
  await expect(page).toHaveTitle('Smile Dental, Kothrud — AERION | Pune');
  await expect(page.locator('h1')).toHaveText(/Smile Dental, Kothrud\./);
  await expect(page.locator('.cs-lead')).toContainText('Not a real client.');
  await expect(page.locator('.cs-tags')).toContainText('CONCEPT PROJECT');
  await expect(page.locator('.cs-back')).toHaveAttribute('href', '/work');
  const dts = (await page.locator('.cs-metrics dt').allTextContents()).map(norm);
  expect(dts).toEqual(['Lighthouse', 'LCP, mobile', 'CLS', 'Delivery']);
  for (const h of ['The business', 'The problem', 'What we built', 'Stack'])
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
  // annotated screenshot: 4 pins match 4 notes
  await expect(page.locator('.cs-anno .cs-pin')).toHaveCount(4);
  await expect(page.locator('.cs-notes li')).toHaveCount(4);
  // WhatsApp flow: night, indexed, links to the live demo
  await expect(page.locator('#flow')).toHaveClass(/nt/);
  await expect(page.locator('#flow .idx > span').first()).toHaveText(/01\s*\/\s*02/);
  await expect(page.locator('#flow a[href="/whatsapp-automation#demo"]')).toBeVisible();
  // prev/next are cyclic
  await expect(page.locator('.cs-pn a')).toHaveCount(2);
  await expect(page.locator('.cs-pn a').first()).toHaveAttribute(
    'href',
    '/work/whatsapp-smile-dental',
  );
  await expect(page.locator('.cs-pn a').last()).toHaveAttribute('href', '/work/name-classes');
  await expect(
    page.getByRole('heading', { level: 2, name: /Let's put your clinic/ }),
  ).toBeVisible();
});

test('case studies: every slug builds; unwritten copy stays as placeholders', async ({ page }) => {
  for (const s of SLUGS) {
    const res = await page.goto(`/work/${s}`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('.cs-lead')).toContainText('Not a real client.');
  }
  await page.goto('/work/align-physio');
  await expect(page.locator('#flow')).toHaveCount(0);
  await expect(page.locator('.cs-anno')).toHaveCount(0);
  await expect(page.getByText(/^\[The business:/)).toBeVisible();
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual(['01 / 01']);
  await page.goto('/work/name-classes');
  await expect(
    page.getByRole('heading', { level: 2, name: /Let's put your institute/ }),
  ).toBeVisible();
});

test('no horizontal overflow at 360px on /work and a case study', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const path of ['/work', '/work/smile-dental']) {
    await page.goto(path);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(w, path).toBeLessThanOrEqual(360);
  }
});
