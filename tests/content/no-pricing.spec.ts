import { test, expect } from '@playwright/test';
import { builtPages, devPages, DIST, pageText, readBuilt, routeOf, walk } from './built';

// Release 2 §2.7: the site never shows a price. Every built page (dev pages too), every sitemap,
// llms.txt and robots.txt, with device mockups ([data-mock]) removed first, and on a role page what
// the job pays ([data-pay]). Only internal hrefs are scanned, so the external link to Meta's rates
// is allowed. public/_redirects is not scanned.

const BANNED: RegExp[] = [
  /₹/,
  /\bpricing\b/i,
  /\bfixed[- ](price|prices|quote|fee)\b/i,
  /\bpackages?\b/i,
  /\bkits?\b/i,
  /\bstarter presence\b/i,
  /\bgrowth (kit|plus)\b/i,
  /\bautomation pro\b/i,
  /\b(clinic|coaching) growth\b/i,
  /\bcare plans?\b/i,
  /\bpaise\b/i,
  /\blive in (7|seven)\b/i,
  /\b\d+[- ]day (delivery|launch|go-live)\b/i,
  /\b50%/i,
  /\bpriceRange\b/i,
  /"@type"\s*:\s*"Offer"/i,
];

const hits = (text: string): string[] =>
  BANNED.flatMap((re) => {
    const m = re.exec(text);
    return m ? [`${re.source} → "${text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}"`] : [];
  });

const internal = (href: string) => href.startsWith('/') || /^https?:\/\/[^/]*aerion/i.test(href);

test.beforeEach(() => test.skip(test.info().project.name !== 'desktop', 'built files: once'));

test('no price wording on any built page outside device mockups', async ({ page }) => {
  const found: string[] = [];
  for (const file of [...builtPages(), ...devPages()]) {
    const html = readBuilt(file);
    if (/\bdata-pay\b/.test(html)) expect(routeOf(file)).toMatch(/^\/careers\/./);
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '');
    const t = await pageText(page, file, { dropMock: true });
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? ''));
    const sources = [t.title, t.body, ...t.attrs, ...ld, ...hrefs.filter(internal)];
    for (const h of sources.flatMap(hits)) found.push(`${routeOf(file)}: ${h}`);
    if (hrefs.some((h) => /^(https?:\/\/[^/]+)?\/pricing\b/.test(h))) found.push(`${routeOf(file)}: links /pricing`);
  }
  expect(found).toEqual([]);
});

test('no price wording in sitemaps, llms.txt or robots.txt', () => {
  const files = walk(DIST).filter((f) => /\.xml$/.test(f) || /\/(llms|robots)\.txt$/.test(f));
  expect(files.length).toBeGreaterThanOrEqual(4);
  const found = files.flatMap((f) => hits(readBuilt(f)).map((h) => `${f}: ${h}`));
  expect(found).toEqual([]);
  for (const f of files.filter((x) => x.endsWith('.xml'))) expect(readBuilt(f), f).not.toMatch(/\/pricing\b/);
});

test('the old /pricing address redirects to /contact', () => {
  expect(readBuilt(`${DIST}/_redirects`)).toMatch(/^\/pricing\s+\/contact\s+301$/m);
  expect(walk(DIST).some((f) => /\/pricing(\.html|\/index\.html)$/.test(f))).toBe(false);
});
