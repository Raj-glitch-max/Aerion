import { test, expect, type Page } from '@playwright/test';
import contact from '../../content/contact.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };
import { contactEmail, mailtoHref } from '../../src/lib/emails';
import { MESSAGES } from '../../src/lib/ui/validate';

// Phase 10d (V2): /contact (§14.6, §17.3, §8.13, §8.18; FA §4; MP §5.1, §5.3).
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));

test('3 sections; the form, the email once set, and the details (FA §4, Release 2 §5.1)', async ({
  page,
}) => {
  await page.goto('/contact');
  await expect(page).toHaveTitle('Contact — AERION');
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual(['01 / 03', '02 / 03', '03 / 03']);
  await expect(page.locator('h1')).toHaveText('Talk to the founders.');
  await expect(page.locator('h1 .sr', { hasText: /\S/ })).toHaveText(contact.hero.h1acc);
  const cols = page.locator('.ct-cols > article');
  const dt = (await page.locator('.ct-dl dt').allTextContents()).map(norm);
  await expect(page.locator('.ct-dl')).toContainText(site.areaServed);
  if (contactEmail) {
    await expect(page.locator('.ct-hero .lead')).toHaveText(contact.hero.lead);
    expect((await cols.locator('h2').allTextContents()).map(norm)).toEqual([
      contact.form.title,
      contact.email.label,
    ]);
    expect(dt).toEqual(contact.details.map((d) => d.label));
    await expect(page.locator('.ct-dl a')).toHaveAttribute('href', mailtoHref(contactEmail));
  } else {
    // the form alone, centred up to 720px, and no promise of an address
    await expect(page.locator('.ct-hero .lead')).toHaveText(contact.hero.leadForm);
    expect((await cols.locator('h2').allTextContents()).map(norm)).toEqual([contact.form.title]);
    const box = await page.locator('.ct-cols').boundingBox();
    const vw = page.viewportSize()?.width ?? 0;
    expect(box?.width ?? 0).toBeLessThanOrEqual(720);
    expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - vw / 2)).toBeLessThan(2);
    expect(dt).toEqual(contact.details.filter((d) => d.value !== '{email}').map((d) => d.label));
    await expect(page.locator('main a[href^="mailto:"]')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText(/by email|write to us/i);
  }
  // nothing from V1: no WhatsApp, phone, scheduler, hours, map
  await expect(page.locator('a[href*="wa.me"], a[href^="tel:"], iframe, dialog')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/Hours|Book a|Call|WhatsApp us/);
});

test('no action bar on /contact; the nav keeps its primary audit button', async ({ page }) => {
  await page.goto('/contact');
  await expect(page.locator('[data-mbar]')).toHaveCount(0);
  await expect(page.locator('.nav a[href="/free-audit"]').first()).toBeAttached();
});

test('email validation on the message form', async ({ page }) => {
  await page.goto('/contact');
  const f = page.locator('form[data-contact-form]');
  const field = f.locator('input[name="email"]');
  const err = f.locator('#f-email-err');
  for (const [v, ok] of [
    ['name@example.com', true],
    ['First.Last@Example.co.in', true],
    ['9876543210', false],
    ['not an email', false],
    ['a@b', false],
    ['name@example.c', false],
  ] as const) {
    await field.fill(v);
    await field.blur();
    if (ok) await expect(err, v).toBeHidden();
    else await expect(err, v).toContainText(MESSAGES.email);
  }
});

test('message form: counter, ?topic= first line, validation, submit morph', async ({ page }) => {
  let body = '';
  await page.route('**/api/contact', async (r) => {
    body = r.request().postData() ?? '';
    await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.goto('/contact?topic=restaurants');
  const f = page.locator('form[data-contact-form]');
  const msg = f.getByLabel('Message', { exact: true });
  await expect(msg).toHaveValue('I run a restaurant. ');
  await expect(msg).toHaveAttribute('maxlength', '1000');
  await expect(f.locator('input[name="topic"]')).toHaveValue('restaurants');
  await msg.fill('Hello there');
  await expect(f.locator('[data-count-out]')).toHaveText('11 / 1,000');
  await f.getByRole('button', { name: contact.form.submit }).click();
  await expect(f.getByLabel('Your name')).toHaveAttribute('aria-invalid', 'true');
  await f.getByRole('checkbox').check();
  await f.getByLabel('Your name').fill('Asha');
  await f.locator('input[name="email"]').fill('123');
  await f.getByRole('button', { name: contact.form.submit }).click();
  await expect(f.locator('#f-email-err')).toContainText(MESSAGES.email);
  await f.locator('input[name="email"]').fill('Asha@Example.com');
  await f.locator('input[name="email"]').blur();
  await f.getByRole('button', { name: contact.form.submit }).click();
  const done = page.locator('[data-form-done]');
  await expect(done).toBeVisible({ timeout: 5000 });
  await expect(done).toHaveText(contact.form.success);
  await expect(done.locator('[tabindex="-1"]')).toBeFocused();
  const sent = new URLSearchParams(body.startsWith('{') ? '' : body);
  expect(body).toContain('Asha@Example.com'.includes('@') ? 'Example.com' : '');
  expect(body).toMatch(/message/);
  expect(sent.get('wa') ?? null).toBeNull();
});

test('?topic= prefills; unknown topics do nothing', async ({ page }) => {
  const msg = page.locator('form[data-contact-form] textarea');
  await page.goto('/contact?topic=whatsapp');
  await expect(msg).toHaveValue("I'd like to talk about WhatsApp booking for my business. ");
  await page.goto('/contact?topic=website');
  await expect(msg).toHaveValue("I'd like to talk about a website for my business. ");
  await page.goto('/contact?topic=custom');
  await expect(msg).toHaveValue('');
  await page.goto('/contact?topic=services');
  await expect(msg).toHaveValue('I run a local services business. ');
  await page.goto('/contact?topic=zzz');
  await expect(msg).toHaveValue('');
});

test('copy email: icon swap, pulse, toast (MP §5.1, §5.3)', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(!contactEmail, 'no business email yet: the page has no copy button');
  // only Chromium knows these permission names; Firefox and WebKit allow writeText on a click
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/contact');
  const btn = page.getByRole('button', { name: 'Copy email address' });
  await expect(btn.locator('.iswap svg.is-on')).toHaveCount(1);
  const first = btn.locator('.iswap svg').first();
  await expect(first).toHaveClass(/is-on/);
  await btn.click();
  await expect(btn.locator('.iswap svg').nth(1)).toHaveClass(/is-on/);
  await expect(
    btn.locator('[data-pulse], .pulse-ring').or(btn.and(page.locator('.pulse-static'))),
  ).toHaveCount(1);
  await expect(page.locator('.toast')).toHaveText(contact.email.copied);
  if (browserName === 'chromium')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(contactEmail);
  await expect(first).toHaveClass(/is-on/, { timeout: 3000 });
});

test('email links fire email_click with no address in the event (FA §5)', async ({ page }) => {
  test.skip(!contactEmail, 'no business email yet: the page has no email link');
  await page.goto('/contact');
  const a = page.locator('.ct-addr');
  await expect(a).toHaveAttribute('href', mailtoHref(contactEmail ?? ''));
  await a.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()));
  await a.click();
  const ev = await events(page);
  expect(ev).toContainEqual({ name: 'email_click', props: { section: 'contact' } });
  expect(JSON.stringify(ev)).not.toContain('@');
});

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/contact');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
