import { test, expect } from '@playwright/test';
import { builtPages, pageText, readBuilt, routeOf } from './built';
import { careersEmail, contactEmail } from '../../src/lib/emails';

// Release 2 §5.2: the site's only addresses are the two in content/site.json → emails. While the
// business address is empty, a mailto appears only on the careers and legal pages. No phone or
// WhatsApp route anywhere outside device mockups.

const KNOWN = [careersEmail, contactEmail].filter((a): a is string => !!a);
const MAILTO_PAGES = /^\/(careers(\/.*)?|privacy|terms|refund-policy|grievance)$/;
const ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** the page's links outside [data-mock], read without running its scripts */
async function links(page: import('@playwright/test').Page, file: string) {
  const html = readBuilt(file).replace(/<script[\s\S]*?<\/script>/g, '');
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  return page.evaluate(() =>
    [...document.querySelectorAll('a[href]')]
      .filter((a) => !a.closest('[data-mock]'))
      .map((a) => a.getAttribute('href') ?? ''),
  );
}

test('every mailto goes to one of the two addresses', async ({ page }) => {
  for (const f of builtPages()) {
    for (const href of await links(page, f)) {
      if (!href.startsWith('mailto:')) continue;
      const to = decodeURIComponent(href.slice(7).split('?')[0] ?? '');
      expect(KNOWN, `${routeOf(f)}: ${href}`).toContain(to);
    }
  }
});

test('without a business address, mailto links stay on the careers and legal pages', async ({
  page,
}) => {
  test.skip(contactEmail !== null, 'the business address is set');
  for (const f of builtPages()) {
    const route = routeOf(f);
    if (MAILTO_PAGES.test(route)) continue;
    const mailto = (await links(page, f)).filter((h) => h.startsWith('mailto:'));
    expect(mailto, route).toEqual([]);
  }
});

test('no phone or WhatsApp route outside device mockups', async ({ page }) => {
  for (const f of builtPages()) {
    const bad = (await links(page, f)).filter((h) =>
      /^(tel:|sms:|whatsapp:)|wa\.me|api\.whatsapp\.com/i.test(h),
    );
    expect(bad, routeOf(f)).toEqual([]);
  }
});

test('no visible address other than the two', async ({ page }) => {
  for (const f of builtPages()) {
    const t = await pageText(page, f, { dropMock: true });
    const found = [t.body, ...t.attrs].join(' ').match(ADDRESS) ?? [];
    const others = found.filter((a) => !KNOWN.includes(a.toLowerCase()));
    // the email field's hint shows the reserved example domain, never a real address
    expect(
      others.filter((a) => !a.endsWith('@example.com')),
      routeOf(f),
    ).toEqual([]);
  }
});
