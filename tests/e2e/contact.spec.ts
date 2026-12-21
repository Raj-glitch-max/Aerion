import { test, expect, type Page } from '@playwright/test';
import contact from '../../content/contact.json' with { type: 'json' };
import { MESSAGES } from '../../src/lib/ui/validate';

// Phase 10d: /contact (§14.6, §17.4, §8.13, §8.18).
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));

test('3 sections, three routes in one .cols grid (§14.6)', async ({ page }) => {
  await page.goto('/contact');
  await expect(page).toHaveTitle('Contact — AERION | Pune');
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual(['01 / 03', '02 / 03', '03 / 03']);
  await expect(page.locator('h1')).toHaveText(/Talk to the people who build it\./);
  const cols = page.locator('.ct-cols > article');
  await expect(cols).toHaveCount(3);
  const hs = (await cols.locator('h2').allTextContents()).map(norm);
  expect(hs).toEqual(['WhatsApp', 'Book a 15-min call', 'Send a message']);
  // 01 is inverted ink with the EXAMPLE chat and the primary WhatsApp button
  const wa = cols.first();
  await expect(wa).toHaveCSS('background-color', 'rgb(11, 11, 10)');
  await expect(wa.getByText('EXAMPLE')).toBeAttached();
  await expect(wa.getByRole('link', { name: 'Chat on WhatsApp' })).toHaveAttribute(
    'href',
    /wa\.me/,
  );
  await expect(wa).toContainText('[1 business hour]');
  // details
  const dl = page.locator('.ct-dl');
  await expect(dl).toContainText('Mon–Sat, 10 am–7 pm');
  await expect(dl).toContainText('Pune and PCMC in person; all of Maharashtra online');
  await expect(dl.getByRole('link', { name: '+91 [phone]' })).toHaveAttribute('href', /^tel:/);
  await expect(page.getByText('No third-party map embed, for speed and privacy.')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('#book lands on the call column; the nav CTA points there', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.locator('.nav a[href="/contact#book"]').first()).toBeAttached();
  await page.goto('/contact#book');
  await expect(page.locator('#book')).toBeInViewport();
});

test('illustrative picker: day/time state, booking button, event (D-092)', async ({ page }) => {
  await page.goto('/contact');
  const col = page.locator('#book');
  await expect(col).toContainText(/slots are illustrative/i);
  const days = col.locator('[data-day]');
  const times = col.locator('[data-time]');
  await expect(days).toHaveCount(contact.DAYS.length);
  await expect(times).toHaveCount(contact.TIMES.length);
  await expect(days.first()).toHaveAttribute('aria-pressed', 'true');
  const book = col.locator('[data-book]');
  await expect(book).toHaveText(/Pick a time/);
  await times.nth(1).click();
  await expect(times.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(book).toHaveText(/Book 11:30/);
  const href = decodeURIComponent((await book.getAttribute('href')) ?? '');
  expect(href).toContain("I'd like to book a 15-min call on MON 22 at 11:30.");
  // a new day clears the time
  await days.nth(2).click();
  await expect(days.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(times.nth(1)).toHaveAttribute('aria-pressed', 'false');
  await expect(book).toHaveText(/Pick a time/);
  // Cal.com is not configured yet: the link opens WhatsApp, the event still fires
  await book.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await book.click();
  expect(await events(page)).toContainEqual({
    name: 'book_call_click',
    props: { section: 'contact' },
  });
  // no third-party script on load or after the click while unconfigured (§16.3)
  const ext = await page.evaluate(() =>
    [...document.scripts].map((s) => s.src).filter((s) => s && !s.startsWith(location.origin)),
  );
  expect(ext).toEqual([]);
});

test('"WhatsApp or email" accepts either (validation)', async ({ page }) => {
  await page.goto('/contact');
  const f = page.locator('form[data-contact-form]');
  const field = f.getByLabel('WhatsApp or email');
  const err = f.locator('#f-contact-err');
  for (const [v, ok] of [
    ['9876543210', true],
    ['+91 98765 43210', true],
    ['name@example.com', true],
    ['12345', false],
    ['not an email', false],
  ] as const) {
    await field.fill(v);
    await field.blur();
    if (ok) await expect(err, v).toBeHidden();
    else await expect(err, v).toContainText(MESSAGES.contact);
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
  await f.getByRole('button', { name: 'Send message' }).click();
  await expect(f.getByLabel('Your name')).toHaveAttribute('aria-invalid', 'true');
  // tick consent first: leaving an invalid field shows its error and shifts the layout below it
  await f.getByRole('checkbox').check();
  await f.getByLabel('Your name').fill('Asha');
  await f.getByLabel('WhatsApp or email').fill('123');
  await f.getByRole('button', { name: 'Send message' }).click();
  await expect(f.locator('#f-contact-err')).toContainText(MESSAGES.contact);
  await f.getByLabel('WhatsApp or email').fill('asha@example.com');
  await f.getByLabel('WhatsApp or email').blur(); // the error clears on blur and the button moves up
  await f.getByRole('button', { name: 'Send message' }).click();
  const done = page.locator('[data-form-done]');
  await expect(done).toBeVisible({ timeout: 5000 });
  await expect(done).toHaveText("Thanks. We'll reply within one working day.");
  await expect(done.locator('[tabindex="-1"]')).toBeFocused();
  expect(body).toContain('asha@example.com');
});

test('?topic=whatsapp and ?topic=custom prefill; unknown topics do nothing', async ({ page }) => {
  const msg = page.locator('form[data-contact-form] textarea');
  await page.goto('/contact?topic=whatsapp');
  await expect(msg).toHaveValue("I'd like a fixed quote for WhatsApp automation. ");
  await page.goto('/contact?topic=custom');
  await expect(msg).toHaveValue("I'd like a quote for custom software. ");
  await page.goto('/contact?topic=local-services');
  await expect(msg).toHaveValue('I run a local services business. ');
  await page.goto('/contact?topic=zzz');
  await expect(msg).toHaveValue('');
});

test('copy email: ✓ for 1.6s and a toast (§8.18)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/contact');
  const btn = page.getByRole('button', { name: 'Copy email address' });
  await btn.click();
  await expect(btn).toHaveClass(/is-done/);
  await expect(page.locator('.toast')).toHaveText('Email copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('[email]');
  await expect(btn).not.toHaveClass(/is-done/, { timeout: 3000 });
});

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/contact');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
