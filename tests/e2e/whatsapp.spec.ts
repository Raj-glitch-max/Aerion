import { test, expect, type Page } from '@playwright/test';
import wa from '../../content/whatsapp-automation.json' with { type: 'json' };
import { cost, costText, GST, RATE } from '../../src/lib/wa/cost';

// Phase 9: /whatsapp-automation (§14.2, §8.14, §8.18).
const URL = '/whatsapp-automation';
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();

test.describe('running-cost maths (§14.2.5), table-driven', () => {
  test.beforeEach(() => test.skip(test.info().project.name !== 'desktop', 'pure maths: once'));
  // [reminders, base, gst, total, total text]
  const cases: [number, string, string, string][] = [
    [0, '₹0.00', '₹0.00', '₹0'],
    [50, '₹5.75', '₹1.04', '₹7'],
    [500, '₹57.50', '₹10.35', '₹68'],
    [1500, '₹172.50', '₹31.05', '₹204'],
    [2000, '₹230.00', '₹41.40', '₹271'],
    [3000, '₹345.00', '₹62.10', '₹407'],
  ];
  for (const [rem, base, gst, total] of cases) {
    test(`${rem} reminders → ${total}`, () => {
      const t = costText(rem);
      expect([t.base, t.gst, t.total]).toEqual([base, gst, total]);
      expect(cost(rem).total).toBe(Math.round(rem * RATE * (1 + GST)));
    });
  }
  test('rate from content, GST 18%, Indian grouping in the line', () => {
    expect(RATE).toBe(0.115);
    expect(GST).toBe(0.18);
    expect(costText(2000).line).toBe('2,000 × ₹0.115');
    expect(costText(500).valuetext).toBe('500 reminders');
  });
});

test('9 sections in order with headings and copy (§14.2)', async ({ page }) => {
  await page.goto(URL);
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `0${n} / 09`));
  await expect(page.locator('h1')).toHaveText('Your WhatsApp, answering at 11 pm.');
  // (while the line reveal runs, SplitText may hold an empty clone of the accent span)
  await expect(page.locator('h1 .sr', { hasText: /\S/ })).toHaveText('answering');
  await expect(page.locator('h1 .nw', { hasText: /\S/ })).toHaveText('11 pm.');
  await expect(page.locator('#top')).toHaveClass(/\bnt\b/);
  await expect(page.locator('#demo')).toHaveClass(/\bnt\b/);
  await expect(page.locator('#cta')).toHaveClass(/\bnt\b/);
  await expect(page.locator('#uses')).toHaveClass(/\bpaper2\b/);
  const h2 = (await page.locator('main h2').allTextContents()).map(norm);
  expect(h2).toEqual([
    'One message in. A booked, reminded customer out.',
    "Six jobs your staff shouldn't do.",
    'Be the customer. Book something.',
    'What reminders actually cost.',
    "Why your number won't get banned.",
    'Already have a website? Just the assistant.',
    'WhatsApp questions, answered.',
    "Let's put you on the map.",
  ]);
  await expect(page.locator('#uses h3')).toHaveText(wa.USES.map((u) => u.t));
  await expect(page.locator('#uses li p')).toHaveText(wa.USES.map((u) => u.d));
  await expect(page.locator('#questions .faq-q')).toHaveCount(wa.FAQ.length);
  await expect(page.locator('a[href="#demo"]', { hasText: 'See it work' })).toHaveCount(1);
});

test('flow: five steps in one list, connectors between them (§14.2.2)', async ({ page }) => {
  await page.goto(URL);
  const items = page.locator('[data-flow] > li');
  await expect(items).toHaveCount(5);
  await expect(page.locator('[data-flow] .flow-t')).toHaveText([
    'Customer message',
    'AERION assistant',
    'Booking saved',
    'Reminder',
    'Review request',
  ]);
  await expect(page.locator('[data-flow] .wire')).toHaveCount(4);
  await expect(page.locator('[data-flow] .wire').first()).toHaveAttribute('aria-hidden', 'true');
  const dir = await page
    .locator('[data-flow]')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(dir).toBe(test.info().project.name.endsWith('mobile') ? 1 : 5);
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`flow connectors end drawn (${motion}) (§8.18)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(URL);
    await page.locator('#uses').scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const offs = await page
      .locator('[data-flow] .wire-on')
      .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).strokeDashoffset)));
    expect(offs.every((o) => o < 0.01)).toBe(true);
    const ys = await page
      .locator('[data-flow-node]')
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).transform));
    expect(ys.every((t) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)')).toBe(true);
  });
}

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`cost calculator (${motion}) (§14.2.5)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(URL);
    const input = page.locator('#rem');
    await input.scrollIntoViewIfNeeded();
    await expect(input).toHaveAttribute('min', '0');
    await expect(input).toHaveAttribute('max', '3000');
    await expect(input).toHaveAttribute('step', '50');
    await expect(input).toHaveValue('500');
    await expect(page.locator('[data-total]')).toHaveText('₹68');
    await input.fill('2000');
    await expect(page.locator('[data-total]')).toHaveText('₹271');
    await expect(page.locator('[data-base]')).toHaveText('₹230.00');
    await expect(page.locator('[data-gst]')).toHaveText('₹41.40');
    await expect(page.locator('[data-line]')).toHaveText('2,000 × ₹0.115');
    await expect(page.locator('[data-rem]')).toHaveText('2,000');
    await expect(input).toHaveAttribute('aria-valuetext', '2,000 reminders');
    await expect(page.locator('[data-total-live]')).toHaveText('2,000 reminders: ₹271 a month');
    // keyboard: one step is 50
    await input.focus();
    await page.keyboard.press('ArrowRight');
    await expect(input).toHaveAttribute('aria-valuetext', '2,050 reminders');
    await page.keyboard.press('End');
    await expect(page.locator('[data-total]')).toHaveText('₹407');
  });
}

test('without JS the calculator shows the default result (§8.1)', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(URL);
  await expect(page.locator('[data-total]')).toHaveText('₹68');
  await expect(page.locator('[data-base]')).toHaveText('₹57.50');
  await expect(page.locator('#rem')).toHaveAttribute('aria-valuetext', '500 reminders');
  await expect(page.locator('.wa-hero-phone .bub')).toHaveCount(4);
  await expect(page.locator('.wa-hero-phone .bub').last()).toBeVisible();
  await expect(page.locator('[data-flow] .wire-on').first()).toHaveCSS('stroke-dashoffset', '0px');
  await ctx.close();
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`demo: vertical switch and a full booking (${motion}) (§8.14)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto(URL);
    const demo = page.locator('#demo');
    await demo.scrollIntoViewIfNeeded();
    await expect(demo.locator('.ch-name')).toContainText('Smile Dental');
    await expect(demo.locator('.ch-name')).toContainText('CONCEPT');
    // clinic: an answer returns to the menu
    await demo.locator('[data-bot-replies] button', { hasText: 'Timings' }).click();
    await expect(demo.locator('#bot-log .bub.bot').last()).toHaveText(
      wa.BOTS.clinic.answers[0] ?? '',
    );
    await expect(demo.locator('[data-bot-replies] button')).toHaveText(wa.BOTS.clinic.menu);
    // switch to restaurant
    await demo.locator('#bot-vert button[data-value="restaurant"]').click();
    await expect(demo.locator('.ch-name')).toContainText(wa.BOTS.restaurant.name);
    await expect(demo.locator('.ch-av')).toHaveText(wa.BOTS.restaurant.initial);
    await expect(demo.locator('#bot-log .bub')).toHaveCount(1);
    await expect(demo.locator('#bot-log .bub')).toHaveText(wa.BOTS.restaurant.hi);
    for (const t of ['Book a table', '4', 'Tonight', '8:30']) {
      await demo.locator('[data-bot-replies] button', { hasText: t }).first().click();
    }
    await expect(demo.locator('#bot-log .bub.bot').last()).toHaveText(
      'Table for 4 booked ✓ Tonight at 8:30. See you then!',
    );
    await expect(demo.locator('[data-bot-replies] button')).toHaveText(['Start over']);
    await expect(demo.locator('[data-bot-replies] button')).toBeFocused();
    await expect(demo.locator('[data-bot-card]')).toBeVisible();
    await expect(demo.locator('[data-bot-cta]')).toHaveText(wa.BOTS.restaurant.cta);
    const ev = await events(page);
    expect(ev).toContainEqual({ name: 'bot_demo_start', props: { vertical: 'clinic' } });
    expect(ev).toContainEqual({ name: 'bot_demo_complete', props: { vertical: 'restaurant' } });
    // switching again resets the chat and hides the card
    await demo.locator('#bot-vert button[data-value="coaching"]').click();
    await expect(demo.locator('#bot-log .bub')).toHaveCount(1);
    await expect(demo.locator('#bot-log .bub')).toHaveText(wa.BOTS.coaching.hi);
    await expect(demo.locator('[data-bot-card]')).toBeHidden();
    await expect(demo.locator('[data-bot-cta]')).toHaveText(wa.BOTS.coaching.cta);
  });
}

test('packages, the Meta rate note with its source, and links (§14.2.7; FA §4, §7)', async ({
  page,
}) => {
  await page.goto(URL);
  await expect(page.locator('.wa-pk-price')).toHaveText(['₹14,999–29,999', '₹1,999–3,999']);
  await expect(page.locator('.wa-pk-rows').first().locator('li')).toHaveCount(4);
  await expect(page.locator('.wa-pk-rows').last().locator('li')).toHaveCount(4);
  await expect(
    page.locator('a[href="/pricing"]', { hasText: 'Bundled with a website' }),
  ).toHaveCount(1);
  await expect(page.locator('.wa-note')).toContainText(
    `₹${wa.META.utilityInr} per delivered utility message in India, before GST. Meta sets this rate and can change it. Checked ${wa.META.checked}.`,
  );
  await expect(page.locator('.wa-note a')).toHaveAttribute('href', wa.META.sourceUrl);
  await expect(page.locator('main')).not.toContainText(/at cost|Chat on WhatsApp/);
  await expect(page.locator('#top .wa-btns a')).toHaveText([/See it work/, 'See pricing']);
  await expect(page.locator('#safe .wa-dont-rows li')).toHaveCount(3);
  await expect(page.locator('.wa-hero-visual')).toHaveAttribute('role', 'img');
});

test('FAQ fires faq_open with the page (§17.5)', async ({ page }) => {
  await page.goto(URL);
  await page.locator('#questions .faq-q').nth(2).click();
  expect(await events(page)).toContainEqual({
    name: 'faq_open',
    props: { page: 'whatsapp-automation', index: 2 },
  });
});

test('no horizontal overflow at 360 and at the project width', async ({ page }) => {
  await page.goto(URL);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 360, height: 780 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test('the nav reads on the night hero at the top of the page (D-084)', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('[data-nav]')).toHaveClass(/night/);
  await expect(page.locator('[data-nav]')).toHaveCSS('color', 'rgb(242, 239, 232)');
});
