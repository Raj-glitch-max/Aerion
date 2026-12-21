import { test, expect } from '@playwright/test';
import pricing from '../../content/pricing.json' with { type: 'json' };

// Phase 12: §18 metadata and §14.9 share images, read from the built pages.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'static output: run once');
});
const SITE = 'https://aerion.example';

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
  expect(pages).toHaveLength(17);
  expect(pages).toEqual(
    expect.arrayContaining(['/', '/pricing', '/work/smile-dental', '/grievance']),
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
    if (p === '/')
      expect(h.title).toBe(
        'AERION — Websites & WhatsApp Booking for Clinics and Coaching Institutes',
      );
    else expect(h.title, p).toMatch(/^.+ — AERION$/);
    expect(`${h.title} ${h.description}`, p).not.toMatch(/Pune|Maharashtra|WhatsApp us/);
    titles.add(h.title);
    expect(h.description.length, `${p}: ${h.description}`).toBeGreaterThanOrEqual(140);
    expect(h.description.length, `${p}: ${h.description}`).toBeLessThanOrEqual(160);
    descs.add(h.description);
    expect(h.canonical).toBe(p === '/' ? SITE : `${SITE}${p}`);
    expect(h.meta('property', 'og:url')).toBe(h.canonical);
    expect(h.meta('name', 'twitter:card')).toBe('summary_large_image');
    const img = h.meta('property', 'og:image') ?? '';
    expect(img).toMatch(new RegExp(`^${SITE}/og/[a-z-]+\\.png$`));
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
      url: SITE,
      email: 'careers.aerion@gmail.com',
      areaServed: { '@type': 'Country', name: 'India' },
      founder: [
        { '@type': 'Person', name: 'Pranav Magar' },
        { '@type': 'Person', name: 'Raj' },
      ],
    });
    const all = JSON.stringify(h.ld);
    expect(all).not.toMatch(
      /legalName|Pvt|LLP|"Review"|AggregateRating|telephone|address|openingHours|sameAs|Pune/,
    );
  }
  for (const p of ['/', '/clinics', '/coaching-institutes']) {
    const s = (await head(request, p)).ld.find((x) => x['@type'] === 'ProfessionalService');
    expect(s, p).toMatchObject({
      priceRange: '₹9,999–₹37,999',
      areaServed: { '@type': 'Country', name: 'India' },
    });
  }
  const svc = (await head(request, '/pricing')).ld.find((x) => x['@type'] === 'Service') as {
    offers: { price: number; priceCurrency: string; name: string }[];
  };
  expect(svc.offers.map((o) => [o.name, o.price, o.priceCurrency])).toEqual(
    pricing.NAMES.other.map((n, i) => [n, pricing.BASE[i], 'INR']),
  );
});

test('every FAQ carries FAQPage matching its accordion', async ({ page }) => {
  for (const p of ['/', '/pricing', '/clinics', '/coaching-institutes', '/whatsapp-automation']) {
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
  for (const s of [
    '₹9,999',
    '₹21,999',
    '₹37,999',
    'across India',
    '/free-audit',
    '/contact',
    'careers.aerion@gmail.com',
  ])
    expect(t).toContain(s);
  // a bracket only as a Markdown link label, never a placeholder
  expect(t.replace(/\[[^\]]+\]\(http[^)]+\)/g, '')).not.toMatch(/Pune|Maharashtra|wa\.me|\+91|\[/);
  const m = (await (await request.get('/manifest.webmanifest')).json()) as {
    icons: { src: string }[];
    theme_color: string;
  };
  expect(m.theme_color).toBe('#F5F3EE');
  for (const i of m.icons) expect((await request.get(i.src)).ok(), i.src).toBe(true);
  for (const f of ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png'])
    expect((await request.get(f)).ok(), f).toBe(true);
});
