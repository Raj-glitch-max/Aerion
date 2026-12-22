import { test, expect } from '@playwright/test';
import { builtFiles, builtPages, DIST, readBuilt, routeOf } from './built';
import { SITE_URL, abs } from '../../src/lib/site';

// Release 2 §4.1 and §4.4: every absolute address in the build comes from SITE_URL, so a new
// domain is a setting. Canonical and og:url agree, the sitemap lists exactly the indexable pages
// and robots.txt points at it.

const meta = (html: string, attr: 'name' | 'property', key: string) =>
  new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(html)?.[1];
const canonicalOf = (html: string) => /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
const noindex = (html: string) => /<meta name="robots" content="noindex/.test(html);
const locs = () =>
  [...readBuilt(`${DIST}/sitemap-0.xml`).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? '');

test('no built file names the placeholder domain or links to example.com', () => {
  // `name@example.com` in the email field's hint is an example address, not a link
  const bad = builtFiles().filter((f) => /aerion\.example|https?:\/\/[^"'\s]*example\.com/.test(readBuilt(f)));
  expect(bad).toEqual([]);
});

test('canonical is SITE_URL plus the path, and og:url matches it', () => {
  for (const f of builtPages()) {
    const html = readBuilt(f);
    if (noindex(html)) {
      expect(canonicalOf(html), f).toBeUndefined();
      continue;
    }
    const canonical = canonicalOf(html);
    expect(canonical, f).toBe(abs(routeOf(f)));
    expect(meta(html, 'property', 'og:url'), f).toBe(canonical);
  }
});

test('the sitemap lists every indexable page and nothing else, all on SITE_URL', () => {
  const listed = locs();
  for (const l of listed) expect(l.startsWith(`${SITE_URL}/`), l).toBe(true);
  const indexable = builtPages()
    .filter((f) => !noindex(readBuilt(f)))
    .map((f) => routeOf(f));
  // the sitemap writes the home page with its trailing slash, as abs('/') does
  expect([...listed].sort()).toEqual(indexable.map((p) => abs(p)).sort());
  const index = readBuilt(`${DIST}/sitemap-index.xml`);
  expect(index).toContain(`<loc>${SITE_URL}/sitemap-0.xml</loc>`);
});

test('robots.txt names the sitemap on SITE_URL', () => {
  const robots = readBuilt(`${DIST}/robots.txt`);
  expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap-index.xml`);
  expect(robots).toMatch(/^User-agent: \*\nAllow: \/$/m);
});
