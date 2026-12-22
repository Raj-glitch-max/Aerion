import { test, expect, type Page } from '@playwright/test';
import verticals from '../../content/verticals.json' with { type: 'json' };
import { contactEmail, mailtoHref } from '../../src/lib/emails';

// Phase 8: /clinics and /coaching-institutes from one template (§14.1).
const PAGES = [
  { path: '/clinics', key: 'clinic', page: 'clinics' },
  { path: '/coaching-institutes', key: 'coaching', page: 'coaching-institutes' },
] as const;
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();

for (const { path, key, page: pageKey } of PAGES) {
  const v = verticals.V[key];
  const en = v.hero.en;

  test.describe(path, () => {
    test('8 sections in order, H1 and copy from verticals.json (§14.1)', async ({ page }) => {
      await page.goto(path);
      const idx = (await page.locator('main .idx > span:first-of-type').allTextContents()).map(
        norm,
      );
      expect(idx).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `0${n} / 08`));
      await expect(page.locator('h1')).toHaveCount(1);
      expect(norm(await page.locator('h1').textContent())).toBe(
        norm(`${en.h1a} ${en.h1b}${en.acc}${en.h1c}`),
      );
      await expect(page.locator('#top .lead')).toHaveText(en.lead);
      await expect(page.locator('#top [data-h="micro"]')).toHaveText(en.micro);
      await expect(page.locator('#problem h2')).toHaveText(
        norm(v.probH.a + v.probH.acc + v.probH.b),
      );
      await expect(page.locator('.v-prob-t')).toHaveText(v.problems.map((p) => p.t));
      await expect(page.locator('.v-setup-t')).toHaveText(v.setup.map((k) => k.t));
      await expect(page.locator('#setup .eb')).toHaveText(`What we set up for your ${v.noun}`);
      await expect(page.locator('#care h2')).toHaveText(`Built carefully for ${v.careFor}.`);
      await expect(page.locator('.v-care-list p')).toHaveText(v.care.map((c) => c.t));
      await expect(page.locator('.v-care-note')).toHaveCount(v.careNote ? 1 : 0);
      await expect(page.locator('.v-setup-col-rows li')).toHaveText(v.setupRows);
      await expect(page.locator('#questions .faq-q')).toHaveCount(6);
      await expect(page.locator('#cta h2')).toHaveText(`Let's put your ${v.noun} on the map.`);
      await expect(page.locator('#cta .lead')).toHaveText(v.ctaSub);
      await expect(page.locator('#cta .btn').first()).toContainText(v.ctaBtn);
    });

    test('the story component is reused with this vertical’s steps (§8.10)', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('#story .story-step .story-t')).toHaveText(
        v.steps.map((s) => s[1] ?? ''),
      );
      await expect(page.locator('#story .idx')).toContainText('04 / 08');
      await expect(page.locator('#story .ss-search [data-seq="query"]').first()).toHaveText(
        v.demo.query,
      );
      await expect(page.locator('#story .ss-site-in b').first()).toHaveText(v.site.brand);
    });

    test('concept labels kept; no metrics row; eyebrow without a city (FA §4)', async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator('#project .tag').first()).toHaveText(/concept project/i);
      await expect(page.locator('#project')).not.toContainText(/LIGHTHOUSE|LCP|CLS/);
      await expect(page.locator('#top .eb').first()).toHaveText(v.eyebrow);
      await expect(page.locator('#top .eb').first()).not.toContainText('Pune');
      await expect(page.locator('.v-proj-h')).toHaveText(v.proj.title);
      await expect(page.locator('.am-label')).toHaveText(v.beaconLabel);
      await expect(page.locator('.am')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.locator('a[href="/pricing"]')).toHaveCount(0);
    });

    test('language switch re-renders the hero and sets lang, without a reload (§4.4, §14.1)', async ({
      page,
    }) => {
      await page.goto(path);
      const sec = page.locator('#top');
      // the heading reveal splits lines (copying data-h onto a piece) until it reverts: wait for
      // the split (is-in) and then for the revert
      await expect(page.locator('#v-h1')).toHaveClass(/is-in/);
      await expect(page.locator('#v-h1 .ln-line')).toHaveCount(0);
      const enSize = await page
        .locator('#v-h1 [data-h="h1a"]')
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      await expect(page.locator('#v-lang button[data-value="mr"]')).toHaveAttribute('lang', 'mr');
      await expect(page.locator('#v-lang button[data-value="hi"]')).toHaveAttribute('lang', 'hi');
      for (const lang of ['mr', 'hi'] as const) {
        const h = v.hero[lang];
        await page.locator(`#v-lang button[data-value="${lang}"]`).click();
        await expect(sec).toHaveAttribute('lang', lang);
        await expect(page.locator('#top .lead')).toHaveText(h.lead);
        await expect(page.locator('#top [data-h="cta"]')).toHaveText(h.cta);
        expect(norm(await page.locator('h1').textContent())).toBe(
          norm(`${h.h1a} ${h.h1b}${h.acc}${h.h1c}`),
        );
        expect(await events(page)).toContainEqual({
          name: 'lang_switch',
          props: { page: pageKey, lang },
        });
      }
      // 104% of the Latin size (§4.4), and English labels keep their own lang
      await expect(page.locator('#v-h1 .ln-line')).toHaveCount(0);
      const hiSize = await page
        .locator('#v-h1 [data-h="h1a"]')
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(hiSize / enSize).toBeCloseTo(1.04, 2);
      await expect(page.locator('#top .eb')).toHaveAttribute('lang', 'en');
      expect(
        await page.locator('#top .eb').evaluate((el) => getComputedStyle(el).fontFamily),
      ).toMatch(/Mono/);
      await page.locator('#v-lang button[data-value="en"]').click();
      await expect(sec).toHaveAttribute('lang', 'en');
      await expect(page.locator('#top .lead')).toHaveText(en.lead);
    });

    test('no horizontal overflow at 360 in every language', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto(path);
      for (const lang of ['en', 'mr', 'hi']) {
        await page.locator(`#v-lang button[data-value="${lang}"]`).click();
        await expect(page.locator('#top')).toHaveAttribute('lang', lang);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        ).toBeLessThanOrEqual(0);
      }
    });

    test('links: concept build per vertical, email in the CTA (FA §4)', async ({ page }) => {
      await page.goto(path);
      const slug = v.proj.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      expect(await page.locator(`a[href="/work/${slug}"]`).count()).toBeGreaterThanOrEqual(1);
      const secondary = page.locator('#top .v-btns a').nth(1);
      await expect(secondary).toHaveText(v.hero.en.secondary);
      await expect(secondary).toHaveAttribute('href', `/work/${slug}`);
      // Release 2 §5.1: "Email us" once the business email is set, "Contact us" until then
      await expect(page.locator('#cta .cta-mail')).toHaveAttribute(
        'href',
        contactEmail ? mailtoHref(contactEmail) : '/contact',
      );
      await expect(page.locator('#cta .cta-mail')).toHaveText(
        contactEmail ? /Email us/ : /Contact us/,
      );
      await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
      if (key === 'clinic') {
        const src = page.locator('.v-care-note a');
        await expect(src).toHaveAttribute('href', /static\.pib\.gov\.in/);
      }
    });
  });
}

test('the small phone keeps its name and status on one line, inside the bar (§14.1)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const { path } of PAGES) {
    await page.goto(path);
    for (const width of [320, 390, 600, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const lines = await page.locator('.v-ph .ch').evaluate((bar) => {
        const box = bar.getBoundingClientRect();
        return ['.ch-name', '.ch-status'].map((sel) => {
          const el = bar.querySelector(sel);
          if (!el) return null;
          const range = document.createRange();
          range.selectNodeContents(el);
          const text = range.getBoundingClientRect();
          const size = parseFloat(getComputedStyle(el).fontSize);
          return {
            oneLine: text.height < size * 2,
            inside: text.top >= box.top && text.bottom <= box.bottom && text.right <= box.right - 4,
          };
        });
      });
      const fine = { oneLine: true, inside: true };
      expect(lines, `${path} at ${width}`).toEqual([fine, fine]);
    }
  }
});

test('the search in the story stays on one line, inside its field (§8.10)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', ...PAGES.map((p) => p.path)]) {
    await page.goto(path);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const field = await page
        .locator('.ss-field')
        .filter({ visible: true })
        .first()
        .evaluate((el) => {
          const box = el.getBoundingClientRect();
          const text = el.querySelector('[data-seq="query"]')?.getBoundingClientRect();
          const caret = el.querySelector('.ss-caret')?.getBoundingClientRect();
          return { lineHeight: text?.height ?? 99, room: box.right - (caret?.right ?? 9999) };
        });
      expect(field.lineHeight, `${path} at ${width}`).toBeLessThan(28);
      expect(field.room, `${path} at ${width}`).toBeGreaterThanOrEqual(8);
    }
  }
});

test('the concept site keeps its bar, headline and button apart (§14.1)', async ({ page }) => {
  for (const { path } of PAGES) {
    await page.goto(path);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const gaps = await page.locator('.v-proj-site').evaluate((el) => {
        const [bar, title, button] = ['.v-site-top', '.v-proj-title', '.v-site-cta'].map((q) =>
          el.querySelector(q)?.getBoundingClientRect(),
        );
        if (!bar || !title || !button) return [];
        return [title.top - bar.bottom, button.top - title.bottom];
      });
      expect(gaps, `${path} at ${width}`).toHaveLength(2);
      for (const gap of gaps) expect(gap, `${path} at ${width}`).toBeGreaterThanOrEqual(15);
    }
  }
});

test('“no-shows” never breaks at its hyphen', async ({ page }) => {
  await page.goto('/clinics');
  await expect(page.locator('#v-h1 .nw', { hasText: /\S/ })).toHaveText('no-shows.');
  await expect(page.locator('#v-h1 .nw', { hasText: /\S/ })).toHaveCSS('white-space', 'nowrap');
});
