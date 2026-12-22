import { test, expect, type Page } from '@playwright/test';
import fa from '../../content/free-audit.json' with { type: 'json' };
import { contactEmail, mailtoHref } from '../../src/lib/emails';

// /free-audit from free-audit.json → COPY (§14.4; FA §4).
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const fill = async (page: Page) => {
  const f = page.locator('form[data-audit-form]');
  await f.getByLabel('Business name').fill('Smile Dental');
  await f.getByLabel('City').fill('Nashik');
  await f.locator('input[name="email"]').fill('owner@example.com');
  await f.getByRole('checkbox').check();
  return f;
};

test('5 sections, headings and copy (§14.4)', async ({ page }) => {
  await page.goto('/free-audit');
  const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(norm);
  expect(idx).toEqual([1, 2, 3, 4, 5].map((n) => `0${n} / 05`));
  await expect(page.locator('h1')).toHaveText(/Free website and Google profile audit\./);
  await expect(page.locator('#privacy')).toBeAttached();
  for (const g of fa.GROUPS) {
    await expect(page.getByRole('heading', { level: 3, name: g.q })).toBeVisible();
    for (const i of g.items) await expect(page.getByText(i.t, { exact: true })).toBeVisible();
  }
  await expect(page.locator('.fa-groups li')).toHaveCount(12);
  // sample report keeps its labels; statuses carry text, not only colour
  await expect(page.locator('.rm')).toContainText('Audit report · sample');
  for (const s of ['NEEDS WORK', 'FAIR', 'GOOD'])
    await expect(page.locator('.rm')).toContainText(s);
  await expect(page.locator('.fa-steps-l > li')).toHaveCount(3);
  expect((await page.locator('.fa-steps-l > li b').allTextContents()).map(norm)).toEqual(
    fa.COPY.steps.map(([, t]) => t),
  );
  await expect(page.locator('.fa-dl')).toContainText(fa.COPY.data.howLong);
  await expect(page.locator('.fa-dl a[href="/privacy"]')).toBeAttached();
  // Release 2 §5.1: deletion requests go to the business email once it is set, else the form
  if (contactEmail)
    await expect(page.locator(`.fa-dl a[href="${mailtoHref(contactEmail)}"]`)).toHaveText(
      contactEmail,
    );
  else {
    await expect(page.locator('.fa-dl a[href="/contact"]')).toHaveText('contact form');
    await expect(page.locator('.fa-dl a[href^="mailto:"]')).toHaveCount(0);
  }
});

test('the form: fields, helpers, hairline compartment (§14.4)', async ({ page }) => {
  await page.goto('/free-audit');
  const f = page.locator('form[data-audit-form]');
  for (const l of fa.COPY.fields.map((x) => x.label).filter((l) => l !== 'Email'))
    await expect(f.getByLabel(l)).toBeVisible();
  const email = f.locator('input[name="email"]');
  await expect(email).toHaveAttribute('type', 'email');
  await expect(email).toHaveAttribute('autocomplete', 'email');
  await expect(f.locator('input[name="wa"], input[type="tel"]')).toHaveCount(0);
  await expect(f.getByLabel('City')).toHaveValue(''); // no default (FA §3)
  await expect(f).toContainText('Optional. Helps us find the right listing.');
  await expect(f).toContainText('The report arrives here.');
  await expect(f.locator('input[name="source"]')).toHaveValue('free-audit');
  const box = await f.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.borderTopWidth, s.backgroundColor, s.borderTopLeftRadius];
  });
  expect(box).toEqual(['1px', 'rgba(0, 0, 0, 0)', '0px']);
  await expect(f.locator('a[href="#privacy"]')).toHaveText('How we use this');
});

test('no Book a call in the nav, no mobile action bar (§14.4, §7.2)', async ({ page }) => {
  await page.goto('/free-audit');
  await expect(page.locator('.nav').getByRole('link', { name: /Book a call/ })).toHaveCount(0);
  await expect(page.locator('.mbar')).toHaveCount(0);
});

test('?type= preselects the business type (D-090)', async ({ page }) => {
  const sel = page.locator('form[data-audit-form] select[name="type"]');
  await page.goto('/free-audit?type=coaching');
  await expect(sel).toHaveValue('Coaching institute');
  await page.goto('/free-audit?type=clinic');
  await expect(sel).toHaveValue('Clinic');
  await page.goto('/free-audit?type=whatsapp');
  await expect(sel).toHaveValue('Clinic');
  await expect(page.locator('[data-interest]')).toHaveValue('whatsapp');
  await page.goto('/free-audit?type=nonsense');
  await expect(sel).toHaveValue('Clinic');
  await expect(page.locator('[data-interest]')).toHaveValue('');
});

test('validation stops an empty submit and names the field', async ({ page }) => {
  await page.goto('/free-audit');
  const f = page.locator('form[data-audit-form]');
  await f.getByRole('button', { name: /Get my free audit/ }).click();
  await expect(f.getByLabel('Business name')).toHaveAttribute('aria-invalid', 'true');
  await expect(f.getByLabel('Business name')).toBeFocused();
});

for (const motion of ['reduce', 'no-preference'] as const) {
  test(`submit morphs to the confirmation (${motion}, §8.13)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    let body = '';
    await page.route('**/api/audit', async (r) => {
      body = r.request().postData() ?? '';
      await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/free-audit?type=coaching');
    const f = await fill(page);
    await f.getByRole('button', { name: /Get my free audit/ }).click();
    const done = page.locator('[data-form-done]');
    await expect(done).toBeVisible({ timeout: 5000 });
    await expect(done).toContainText(fa.COPY.success);
    if (contactEmail)
      await expect(done.locator(`a[href="${mailtoHref(contactEmail)}"]`)).toHaveText(contactEmail);
    else {
      await expect(done).toContainText(fa.COPY.successSubNoEmail);
      await expect(done.locator('a[href^="mailto:"]')).toHaveCount(0);
    }
    await expect(done.locator('[tabindex="-1"]')).toBeFocused();
    expect(body).toContain('free-audit');
    expect(body).toContain('owner@example.com');
    const ev = await page.evaluate(() =>
      window.__aerionEvents?.find((e) => e.name === 'audit_form_submit'),
    );
    expect(ev?.props).toEqual({ source_page: '/free-audit', type: 'Coaching institute' });
  });
}

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/free-audit');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('the sample mark reads whole across the report', async ({ page }) => {
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/free-audit');
    const cut = await page.locator('.rm-mark text').evaluate((text: SVGTextElement) => {
      const card = text.closest('.rm')?.getBoundingClientRect();
      const toScreen = text.getScreenCTM();
      if (!card || !toScreen) throw new Error('the mark is not on the page');
      const from = text.getStartPositionOfChar(0).x;
      const to = text.getEndPositionOfChar('SAMPLE'.length - 1).x;
      // the line the letters stand on and the line their tops reach
      return [124, 38]
        .flatMap((y) => [from, to].map((x) => new DOMPoint(x, y).matrixTransform(toScreen)))
        .filter((p) => p.x < card.left || p.x > card.right).length;
    });
    expect(cut, `corners outside the card at ${width}px`).toBe(0);
  }
});
