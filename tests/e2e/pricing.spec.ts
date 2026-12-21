import { test, expect, type Page } from '@playwright/test';
import pricing from '../../content/pricing.json' with { type: 'json' };
import { quote, quoteMessage, type QuoteState } from '../../src/lib/pricing/quote';

// Phase 7: /pricing (§13, §17.3).
const st = (o: Partial<QuoteState>): QuoteState => ({
  vert: 'clinic',
  pkg: 1,
  add: {},
  pages: 0,
  city: 0,
  ...o,
});

test.describe('configurator maths (§13 item 3), table-driven', () => {
  test.beforeEach(() => test.skip(test.info().project.name !== 'desktop', 'pure maths: once'));
  const cases: [string, QuoteState, number, number][] = [
    ['default Growth Kit', st({}), 21999, 11000],
    ['Starter + Marathi', st({ pkg: 0, add: { mr: true } }), 12999, 6500],
    [
      'Growth Kit + every add-on',
      st({ add: { mr: true, hi: true, ai: true, crm: true, photo: true } }),
      45996,
      22998,
    ],
    [
      'Plus: inPlus add-ons are included, not charged',
      st({ pkg: 2, add: { mr: true, hi: true, ai: true, crm: true } }),
      37999,
      19000,
    ],
    [
      'Plus + photo shoot (not inPlus) + 2 cities',
      st({ pkg: 2, add: { photo: true }, city: 2 }),
      45998,
      22999,
    ],
    [
      'pages and cities at the 10 cap',
      st({ pkg: 0, pages: 10, city: 10 }),
      9999 + 15000 + 25000,
      25000,
    ],
    ['steppers clamp to 0–10', st({ pkg: 0, pages: 14, city: -3 }), 9999 + 15000, 12500],
    ['coaching uses the same prices', st({ vert: 'coaching', pkg: 1, pages: 1 }), 23499, 11750],
  ];
  for (const [name, s, total, advance] of cases) {
    test(name, () => {
      const q = quote(s);
      expect(q.total).toBe(total);
      expect(q.advance).toBe(advance);
      expect(q.advance).toBe(Math.round(total * 0.5));
      expect(q.balance).toBe(total - advance);
      expect(q.lines.reduce((t, l) => t + l.price, 0)).toBe(total);
    });
  }
  test('prices come from pricing.json', () => {
    expect(pricing.BASE).toEqual([9999, 21999, 37999]);
    for (const a of pricing.ADDONS) {
      const q = quote(st({ pkg: 0, add: { [a.id]: true } }));
      expect(q.total).toBe(9999 + a.price);
    }
  });
  test('§17.3 message format, exactly', () => {
    const q = quote(st({ add: { mr: true }, pages: 2 }));
    expect(quoteMessage(q)).toBe(
      'Hi AERION, here is my quote from your website:\n' +
        '• Clinic Growth Kit: ₹21,999\n' +
        '• Marathi pages: ₹3,000\n' +
        '• Extra pages ×2: ₹3,000\n' +
        'Total: ₹27,999 (50% to start: ₹14,000)',
    );
  });
});

// §17.3: "Email this quote" is a mailto with the summary; "Request this quote" opens /contact?quote=
const quoteText = async (page: Page) => {
  const href = (await page.locator('[data-mail]').getAttribute('href')) ?? '';
  expect(href.startsWith('mailto:careers.aerion@gmail.com?subject=Quote%20request&body=')).toBe(
    true,
  );
  return decodeURIComponent(href.split('&body=')[1] ?? '');
};
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));
const scrollToQuote = async (page: Page) => {
  await page.locator('#quote .p-pkgs').scrollIntoViewIfNeeded();
};

test('8 sections in order, one H1, headings from the spec (§13)', async ({ page }) => {
  await page.goto('/pricing');
  const idx = await page.locator('main .idx > span:first-of-type').allTextContents();
  expect(idx.map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(
    [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `0${n} / 08`),
  );
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('Fixed prices. No surprises.');
  for (const h of [
    'Pick a kit. Add what you need.',
    "Care doesn't stop at launch.",
    'DIY builder, freelancer, or us.',
    'Costs you pay to others.',
    'Half to start. Half when you approve.',
    'Pricing questions, answered.',
  ])
    await expect(page.getByRole('heading', { name: h })).toHaveCount(1);
});

test('package columns: server prices, one RECOMMENDED, rows aligned across columns (§7.19)', async ({
  page,
}, info) => {
  // a layout check: measure without the entrance animation, which ends later in Firefox
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/pricing');
  await expect(page.locator('.p-price')).toHaveText(['₹9,999', '₹21,999', '₹37,999']);
  await expect(page.locator('.p-col .tag-rec')).toHaveCount(1);
  await expect(page.locator('.p-col').nth(1)).toHaveClass(/is-rec/);
  await expect(page.locator('.p-custom')).toContainText('from ₹40,000');
  if (!info.project.name.endsWith('desktop')) return;
  const tops = await page
    .locator('.p-col')
    .evaluateAll((cols) =>
      cols.map((c) =>
        [...c.querySelectorAll('.p-row')].map((r) => Math.round(r.getBoundingClientRect().top)),
      ),
    );
  expect(tops[1]).toEqual(tops[0]);
  expect(tops[2]).toEqual(tops[0]);
});

test('vertical toggle swaps plan names, rows and configurator names; fires pricing_toggle', async ({
  page,
}) => {
  await page.goto('/pricing');
  await page.locator('#p-vert button', { hasText: 'Coaching' }).click();
  await expect(page.locator('[data-plan-name]')).toHaveText(pricing.NAMES.coaching);
  await expect(page.locator('.p-col').first().locator('[data-k]').nth(1)).toHaveText(
    'Course and batch pages',
  );
  await expect(page.locator('.p-pkgs .rc-name')).toHaveText(pricing.NAMES.coaching);
  await expect(page.locator('.p-line').first()).toContainText('Coaching Growth Kit');
  expect(await events(page)).toContainEqual({
    name: 'pricing_toggle',
    props: { vertical: 'coaching' },
  });
  await page.locator('#p-vert button', { hasText: 'Other' }).click();
  await expect(page.locator('[data-plan-name]')).toHaveText(pricing.NAMES.other);
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`configurator end to end (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/pricing');
    await scrollToQuote(page);
    const total = page.locator('[data-total]');
    await expect(total).toHaveText('₹21,999');
    // add Marathi, two extra pages
    await page.locator('[data-addon="mr"] [role="switch"]').click();
    const morePages = page.getByRole('button', { name: 'More extra pages' });
    await morePages.click();
    await morePages.click();
    await expect(total).toHaveText('₹27,999');
    await expect(page.locator('[data-advance]')).toHaveText('₹14,000');
    await expect(page.locator('[data-balance]')).toHaveText('₹13,999');
    await expect(page.locator('[data-total-live]')).toContainText('Total ₹27,999');
    expect(await quoteText(page)).toBe(
      'Hi AERION, here is my quote from your website:\n• Clinic Growth Kit: ₹21,999\n• Marathi pages: ₹3,000\n• Extra pages ×2: ₹3,000\nTotal: ₹27,999 (50% to start: ₹14,000)',
    );
    await expect(page.locator('[data-send]')).toHaveAttribute(
      'href',
      '/contact?quote=clinic,1,2,0,mr',
    );
    await expect(page.locator('[data-send]')).toHaveText(/Request this quote/);
    await expect(page.locator('[data-mail]')).toHaveText('Email this quote');
    // Growth Plus: inPlus add-ons lock as INCLUDED and drop out of the total
    await page.locator('.p-pkgs .rc').nth(2).click();
    for (const id of ['mr', 'hi', 'ai', 'crm']) {
      const row = page.locator(`[data-addon="${id}"]`);
      await expect(row.locator('[role="switch"]')).toBeDisabled();
      await expect(row.locator('[role="switch"]')).toHaveAttribute('aria-checked', 'true');
      await expect(row.locator('[data-meta]')).toHaveText('INCLUDED');
    }
    await expect(page.locator('[data-addon="photo"] [role="switch"]')).toBeEnabled();
    await expect(total).toHaveText('₹40,999');
    await expect(page.locator('.p-line')).toHaveCount(2);
    // back to Starter: Marathi is still chosen and charged again
    await page.locator('.p-pkgs .rc').nth(0).click();
    await expect(total).toHaveText('₹15,999');
    // the send button records the event
    await page.evaluate(() =>
      document.querySelector('[data-send]')?.addEventListener('click', (e) => e.preventDefault()),
    );
    const sheet = page.locator('.p-sum.is-sheet [data-sum-toggle]');
    if (await sheet.isVisible()) await sheet.click();
    await page.locator('[data-send]').click();
    expect(await events(page)).toContainEqual({
      name: 'configurator_quote_sent',
      props: { pkg: 0, total: 15999 },
    });
  });
}

test('steppers stop at 0 and 10, keyboard operable (§7.11, §16.1)', async ({ page }) => {
  await page.goto('/pricing');
  await scrollToQuote(page);
  const fewer = page.getByRole('button', { name: 'Fewer city landing pages' });
  const more = page.getByRole('button', { name: 'More city landing pages' });
  await expect(fewer).toBeDisabled();
  await more.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('Enter');
  await expect(page.locator('#q-city')).toHaveText('10');
  await expect(more).toBeDisabled();
  // at the cap, focus moves to the usable button (Stepper, §7.11)
  await expect(fewer).toBeFocused();
  await expect(page.locator('[data-total]')).toHaveText('₹46,999');
  // a switch toggles with Space
  await page.locator('[data-addon="ai"] [role="switch"]').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-addon="ai"] [role="switch"]')).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('without JS the summary shows the default quote and working quote links (§8.1)', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/pricing');
  await expect(page.locator('[data-total]')).toHaveText('₹21,999');
  await expect(page.locator('[data-total]')).toBeVisible();
  await expect(page.locator('.p-line')).toHaveCount(1);
  await expect(page.locator('[data-send]')).toHaveAttribute('href', '/contact?quote=clinic,1,0,0');
  const href = (await page.locator('[data-mail]').getAttribute('href')) ?? '';
  expect(decodeURIComponent(href)).toContain('Total: ₹21,999 (50% to start: ₹11,000)');
  await ctx.close();
});

test('mobile: the summary is a 64px bottom sheet; the action bar steps aside (§13, §15)', async ({
  page,
}, info) => {
  test.skip(!info.project.name.endsWith('mobile'), 'mobile only');
  await page.goto('/pricing');
  await scrollToQuote(page);
  const bar = page.locator('[data-sum-toggle]');
  await expect(bar).toBeVisible();
  const box = await bar.boundingBox();
  expect(Math.round(box?.height ?? 0)).toBe(64);
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeLessThanOrEqual(844);
  await expect(page.locator('#sum-body')).toBeHidden();
  await expect(page.locator('[data-mbar]')).not.toHaveClass(/show/);
  await bar.click();
  await expect(bar).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#sum-body')).toBeVisible();
  await expect(page.locator('[data-send]')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sum-body')).toBeHidden();
  // the comparison is stacked compartments, never a sideways table
  await expect(page.locator('.p-cmp-t')).toBeHidden();
  await expect(page.locator('.p-cmp-card')).toHaveCount(3);
});

test('no horizontal overflow at 360 and 1440', async ({ page }) => {
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pricing');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
});

test('FA §3 removals; the four FAQ items; FAQ opens and fires faq_open (§17.5)', async ({
  page,
}) => {
  await page.goto('/pricing');
  const main = page.locator('main');
  await expect(main).not.toContainText(/Razorpay|at cost|₹149|GST status|make good|Book a 15/i);
  await expect(page.locator('#compare')).toContainText(pricing.COMPARE_DIY_PRICE);
  const qs = page.locator('#questions .faq-q');
  await expect(qs).toHaveCount(pricing.FAQ.length);
  for (const [i, [q]] of pricing.FAQ.entries()) await expect(qs.nth(i)).toContainText(q ?? '');
  await page.getByRole('button', { name: pricing.FAQ[2]?.[0] ?? '' }).click();
  expect(await events(page)).toContainEqual({
    name: 'faq_open',
    props: { page: 'pricing', index: 2 },
  });
});
