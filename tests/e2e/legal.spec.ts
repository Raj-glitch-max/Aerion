import { test, expect } from '@playwright/test';
import legal from '../../content/legal.json' with { type: 'json' };
import { legalEmail, mailtoHref } from '../../src/lib/emails';

// Phase 10f (V2): /privacy, /terms, /refund-policy, /grievance (§14.8, §8.18; FA §3 item 8).
const PATHS: Record<string, string> = {
  privacy: '/privacy',
  terms: '/terms',
  refund: '/refund-policy',
  grievance: '/grievance',
};
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const desktopOnly = () =>
  test.skip(!test.info().project.name.endsWith('desktop'), 'desktop layout');
const mobileOnly = () => test.skip(!test.info().project.name.endsWith('mobile'), 'mobile layout');

for (const doc of legal.DOCS) {
  const path = PATHS[doc.key] ?? '';
  test(`${path}: chips, title, meta line, every clause from legal.json`, async ({ page }) => {
    await page.goto(path);
    const chips = page.locator('.lg-docs a');
    await expect(chips).toHaveCount(4);
    await expect(page.locator('.lg-docs a[aria-current="page"]')).toHaveText(doc.name);
    await expect(page.locator('h1')).toHaveText(doc.title);
    await expect(page.locator('.lg-meta')).toHaveText(
      `LAST UPDATED ${legal.UPDATED.toUpperCase()} · VERSION ${legal.VERSION}`,
    );
    await expect(page.locator('.lg-meta')).toHaveText(
      'LAST UPDATED 22 DECEMBER 2026 · VERSION 1.1',
    );
    await expect(page.locator('.phd, .lg-officer')).toHaveCount(0);
    const h2 = (await page.locator('.lg-doc h2').allTextContents()).map(norm);
    expect(h2).toEqual(doc.sections.map((s, i) => `${String(i + 1).padStart(2, '0')} ${s.t}`));
    // every paragraph renders verbatim, with legalEmail in place of its token (Release 2 §2.6)
    const paras = doc.sections.flatMap((s) => [
      ...s.body,
      ...('subs' in s && s.subs ? s.subs.flatMap((u) => u.body) : []),
    ]);
    const shown = (await page.locator('.lg-doc section p').allTextContents()).map(norm);
    expect(shown).toEqual(paras.map((t) => norm(t.replaceAll('{legalEmail}', legalEmail))));
    const subs = doc.sections.flatMap((s) => ('subs' in s && s.subs ? s.subs : []));
    await expect(page.locator('.lg-doc h3')).toHaveCount(subs.length);
  });
}

test('eyebrow stays 12px inside .doc (§14.8)', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.locator('.lg-doc > p.eb')).toHaveCSS('font-size', '12px');
  await expect(page.locator('.lg-doc section p').first()).toHaveCSS('font-size', '17px');
});

test('grievance: the email, how to raise it, no officer name (FA §3 item 10)', async ({ page }) => {
  await page.goto('/grievance');
  const doc = page.locator('.lg-doc');
  await expect(doc.locator(`section a[href="${mailtoHref(legalEmail)}"]`).first()).toBeVisible();
  await expect(doc).toContainText('one working day');
  await expect(doc).not.toContainText(/Grievance Officer:/);
});

test('desktop TOC: sticky at 104px, scroll-spy follows the reading band', async ({ page }) => {
  desktopOnly();
  await page.goto('/privacy');
  const toc = page.locator('[data-toc]');
  await expect(toc).toBeVisible();
  await expect(toc).toHaveCSS('position', 'sticky');
  await expect(toc).toHaveCSS('top', '104px');
  await expect(toc.locator('a')).toHaveCount(legal.DOCS[0]?.sections.length ?? 0);
  await expect(toc.locator('a[aria-current="location"]')).toHaveAttribute('href', '#privacy-1');
  await page.locator('#privacy-6').evaluate((h) => {
    const y = h.getBoundingClientRect().top + scrollY - innerHeight * 0.32;
    window.scrollTo(0, y);
  });
  await expect(toc.locator('a[aria-current="location"]')).toHaveAttribute('href', '#privacy-6');
  // the active link gets ink text and an ink rule
  await expect(toc.locator('a[aria-current="location"]')).toHaveCSS('color', 'rgb(11, 11, 10)');
});

test('TOC click scrolls the clause under the nav', async ({ page }) => {
  desktopOnly();
  await page.goto('/terms');
  await page.locator('[data-toc] a[href="#terms-4"]').click();
  await expect
    .poll(() => page.locator('#terms-4').evaluate((h) => Math.round(h.getBoundingClientRect().top)))
    .toBeLessThan(110);
  await expect(page).toHaveURL(/#terms-4$/);
});

test('mobile: the TOC is a collapsible "On this page"', async ({ page }) => {
  mobileOnly();
  await page.goto('/refund-policy');
  await expect(page.locator('[data-toc]')).toBeHidden();
  const det = page.locator('details.lg-toc-m');
  await expect(det).toBeVisible();
  await expect(det.locator('a').first()).toBeHidden();
  await det.locator('summary').click();
  await expect(det.locator('a')).toHaveCount(
    legal.DOCS.find((d) => d.key === 'refund')?.sections.length ?? 0,
  );
  await expect(det.locator('a').first()).toBeVisible();
});

test('print: only the document, black on white at 11pt (§14.8)', async ({ page }) => {
  await page.goto('/privacy');
  await page.emulateMedia({ media: 'print' });
  for (const sel of ['header.nav', 'footer', '[data-toc]', '.lg-toc-m', '.lg-docs'])
    await expect(page.locator(sel).first(), sel).toBeHidden();
  await expect(page.locator('.mbar')).toBeHidden();
  await expect(page.locator('.lg-doc section p').first()).toHaveCSS('color', 'rgb(11, 11, 10)');
  await expect(page.locator('.lg-doc section p').first()).toHaveCSS('font-size', /^14\.6/);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('no overflow at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const p of Object.values(PATHS)) {
    await page.goto(p);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(
      360,
    );
  }
});
