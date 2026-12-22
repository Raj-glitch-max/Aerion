import { test, expect } from '@playwright/test';

// Phase 12: §18 metadata and §14.9 share images, read from the built pages.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'static output: run once');
});
import { SITE_URL as SITE, abs } from '../../src/lib/site';
import { careersEmail, contactEmail } from '../../src/lib/emails';
import founders from '../../content/founders.json' with { type: 'json' };

type Ld = Record<string, unknown> & { '@type'?: string };
async function head(request: import('@playwright/test').APIRequestContext, path: string) {
  const html = await (await request.get(path)).text();
  const meta = (attr: string, key: string) =>
    html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1] ?? null;
  const ld: Ld[] = [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].map((m) => JSON.parse(m[1] ?? '{}') as Ld);
  const decode = (s: string | null) =>
    (s ?? '')
      .replace(/&amp;/g, '&')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"');
  return {
    html,
    title: decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? null),
    description: decode(meta('name', 'description')),
    canonical: html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null,
    meta,
    ld,
  };
}

let pages: string[] = [];
test.beforeAll(async ({ request }, info) => {
  if (info.project.name !== 'desktop') return;
  const xml = await (await request.get('/sitemap-0.xml')).text();
  pages = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => (m[1] ?? '').replace(SITE, '') || '/',
  );
});

test('sitemap: every public page, no dev pages or 404; robots points at it', async ({
  request,
}) => {
  // the open roles come and go; every other page is fixed
  const roles = pages.filter((p) => /^\/careers\/(?!open-application$)/.test(p));
  expect(pages.length - roles.length).toBe(18);
  expect(pages).not.toContain('/pricing');
  expect(pages).toEqual(
    expect.arrayContaining(['/', '/about', '/work/smile-dental', '/grievance']),
  );
  expect(pages.some((p) => p.startsWith('/dev') || p.includes('404'))).toBe(false);
  expect((await request.get('/sitemap-index.xml')).ok()).toBe(true);
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/User-agent: \*\nAllow: \//);
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap-index.xml`);
  expect(robots).not.toMatch(/Disallow: \/\n/);
});

test('titles, descriptions, canonicals and share tags on every page (§18, §14.9)', async ({
  request,
}) => {
  const titles = new Set<string>();
  const descs = new Set<string>();
  for (const p of pages) {
    const h = await head(request, p);
    if (p === '/') expect(h.title).toBe('AERION — Websites, Google Profiles & WhatsApp Booking');
    else expect(h.title, p).toMatch(/^.+ — AERION$/);
    // Release 2 §4.2: share previews cut longer titles
    expect(h.title.length, h.title).toBeLessThan(60);
    expect(`${h.title} ${h.description}`, p).not.toMatch(/Pune|Maharashtra|WhatsApp us/);
    titles.add(h.title);
    expect(h.description.length, `${p}: ${h.description}`).toBeGreaterThanOrEqual(110);
    expect(h.description.length, `${p}: ${h.description}`).toBeLessThanOrEqual(160);
    descs.add(h.description);
    expect(h.canonical).toBe(abs(p));
    expect(h.meta('property', 'og:url')).toBe(h.canonical);
    expect(h.meta('name', 'twitter:card')).toBe('summary_large_image');
    const img = h.meta('property', 'og:image') ?? '';
    expect(img).toMatch(new RegExp(`^${SITE}/og/[a-z0-9-]+\\.png$`));
    const res = await request.get(img.replace(SITE, ''));
    expect(res.ok(), img).toBe(true);
    expect(res.headers()['content-type']).toContain('image/png');
    // PNG header: 1200 × 630
    const b = await res.body();
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1200, 630]);
  }
  expect(titles.size).toBe(pages.length);
  expect(descs.size).toBe(pages.length);
});

test('JSON-LD: Organization everywhere, honest, and the page types §18 lists', async ({
  request,
}) => {
  for (const p of pages) {
    const h = await head(request, p);
    const org = h.ld.find((x) => x['@type'] === 'Organization');
    expect(org, p).toMatchObject({
      name: 'AERION',
      url: abs('/'),
      areaServed: { '@type': 'Country', name: 'India' },
      logo: abs('/icon-512.png'),
    });
    // Release 2 §5.1: the business email and its contact point only once the email is set;
    // §3.7: the careers address on /careers alone
    const points = [
      ...(contactEmail ? [['customer service', contactEmail]] : []),
      ...(p === '/careers' ? [['recruitment', careersEmail]] : []),
    ].map(([contactType, email]) => ({
      '@type': 'ContactPoint',
      contactType,
      email,
      areaServed: { '@type': 'Country', name: 'India' },
    }));
    expect(org?.['email'], p).toBe(contactEmail ?? undefined);
    expect(org?.['contactPoint'] ?? [], p).toEqual(points);
    expect(
      h.ld.filter((x) => x['@type'] === 'WebSite'),
      p,
    ).toEqual([
      expect.objectContaining({
        name: 'AERION',
        url: abs('/'),
        publisher: { '@id': org?.['@id'] },
      }),
    ]);
    // name and job title only, from content/founders.json
    expect(org?.['founder'], p).toEqual(
      founders.founders.map((f) => ({ '@type': 'Person', name: f.name, jobTitle: f.designation })),
    );
    // Release 2 §4.4: one business entity, and nothing it cannot back
    expect(
      h.ld.filter((x) => /Organization|Service|Business/.test(String(x['@type']))),
      p,
    ).toHaveLength(1);
    // a job posting names the site as its employer's (tests/content/careers-build.spec.ts)
    const all = JSON.stringify(h.ld.filter((x) => x['@type'] !== 'JobPosting'));
    expect(all).not.toMatch(
      /legalName|Pvt|LLP|"Review"|AggregateRating|telephone|address|openingHours|sameAs|priceRange|Offer|Pune/,
    );
  }
});

test('every FAQ carries FAQPage matching its accordion', async ({ page }) => {
  for (const p of ['/', '/clinics', '/coaching-institutes', '/whatsapp-automation']) {
    await page.goto(p);
    const lds = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((e) => JSON.parse(e.textContent ?? '{}')));
    const faq = lds.filter((x) => x['@type'] === 'FAQPage');
    expect(faq, p).toHaveLength(1);
    const qs = (faq[0].mainEntity as { name: string }[]).map((q) => q.name);
    const shown = (await page.locator('[data-acc] .faq-h').allTextContents()).map((t) =>
      t
        .replace(/^\s*\d{2}\s*/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    expect(qs.length, p).toBe(shown.length);
    for (const q of qs)
      expect(
        shown.some((s) => s.includes(q)),
        q,
      ).toBe(true);
  }
});

test('noindex pages carry no canonical', async ({ request }) => {
  for (const p of ['/dev/kitchen-sink', '/this-page-does-not-exist']) {
    const h = await head(request, p);
    expect(h.html).toContain('<meta name="robots" content="noindex, nofollow"');
    expect(h.canonical).toBeNull();
  }
});

test('llms.txt, manifest and icons', async ({ request }) => {
  const llms = await request.get('/llms.txt');
  expect(llms.headers()['content-type']).toContain('text/plain');
  const t = await llms.text();
  expect(t).toMatch(/^# AERION\n\n> /);
  expect(t).not.toMatch(/₹|pricing|package/i);
  for (const s of ['across India', '/free-audit', '/contact']) expect(t).toContain(s);
  // Release 2 §4.3: the business email only once it exists
  const start = /## How to start\n([\s\S]*?)\n\n/.exec(t)?.[1] ?? '';
  if (contactEmail) expect(start).toContain(`- Email: ${contactEmail}`);
  else expect(start).not.toContain('- Email:');
  // a bracket only as a Markdown link label, never a placeholder
  expect(t.replace(/\[[^\]]+\]\(http[^)]+\)/g, '')).not.toMatch(/Pune|Maharashtra|wa\.me|\+91|\[/);
  // Release 2 §4.3: the manifest names the site, opens in the browser and lists two icons
  const m = (await (await request.get('/manifest.webmanifest')).json()) as Record<
    string,
    unknown
  > & {
    icons: { src: string; sizes: string }[];
  };
  expect(m).toMatchObject({
    name: 'AERION',
    short_name: 'AERION',
    start_url: '/',
    display: 'browser',
    theme_color: '#F5F3EE',
    background_color: '#F5F3EE',
  });
  expect(m.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512']);
  for (const i of m.icons) {
    const b = await (await request.get(i.src)).body();
    const side = Number(i.sizes.split('x')[0]);
    expect([b.readUInt32BE(16), b.readUInt32BE(20)], i.src).toEqual([side, side]);
  }
  for (const f of ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png'])
    expect((await request.get(f)).ok(), f).toBe(true);
});
