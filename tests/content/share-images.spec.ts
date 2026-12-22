import { test, expect } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { builtPages, DIST, readBuilt, routeOf } from './built';
import { SITE_URL } from '../../src/lib/site';

// Release 2 §4.2: every page shares a 1200 × 630 PNG of at most 250 KB that exists in the build.
// A page with its own image describes it with its H1; the rest (legal pages, 404) share the
// default image, which carries the Home headline.

const meta = (html: string, attr: 'name' | 'property', key: string) =>
  new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(html)?.[1];
const decode = (s: string) =>
  s
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
/** the H1 as plain text: tags dropped, whitespace collapsed */
const h1Text = (html: string) =>
  decode(
    (/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '')
      .replace(/<br\s*\/?>/g, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();

test('every og:image is a 1200 × 630 PNG of 250 KB or less in the build', () => {
  const pages = builtPages();
  expect(pages.length).toBeGreaterThan(10);
  for (const f of pages) {
    const html = readBuilt(f);
    const img = meta(html, 'property', 'og:image') ?? '';
    expect(img, f).toMatch(new RegExp(`^${SITE_URL}/og/[a-z0-9-]+\\.png$`));
    expect(meta(html, 'name', 'twitter:image'), f).toBe(img);
    const file = `${DIST}${img.slice(SITE_URL.length)}`;
    const png = readFileSync(file);
    expect(png.subarray(1, 4).toString('latin1'), file).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual([1200, 630]);
    expect(statSync(file).size, file).toBeLessThanOrEqual(250 * 1024);
    expect(meta(html, 'property', 'og:image:width'), f).toBe('1200');
    expect(meta(html, 'property', 'og:image:height'), f).toBe('630');
  }
});

test('the image alt is the headline on the image', () => {
  const home = h1Text(readBuilt(`${DIST}/index.html`));
  expect(home).toBe('Get found. Get booked.');
  for (const f of builtPages()) {
    const html = readBuilt(f);
    const alt = decode(meta(html, 'property', 'og:image:alt') ?? '');
    const own = !meta(html, 'property', 'og:image')?.endsWith('/og/default.png');
    expect(alt, routeOf(f)).toBe(own ? h1Text(html) : home);
  }
});

test('legal pages, the 404 and /careers/applied use the default image; the rest have their own', () => {
  for (const f of builtPages()) {
    const route = routeOf(f);
    const img = meta(readBuilt(f), 'property', 'og:image') ?? '';
    const shared = /^\/(privacy|terms|refund-policy|grievance|404|careers\/applied)$/.test(route);
    expect(img.endsWith('/og/default.png'), route).toBe(shared);
  }
});
