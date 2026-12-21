/**
 * §18 SEO data. `SITE_URL` stays a reserved `.example` host until the founders confirm the
 * production domain (LAUNCH_CHECKLIST); astro.config.mjs reads it for `site`.
 */
import pricing from '@content/pricing.json' with { type: 'json' };
import founders from '@content/founders.json' with { type: 'json' };
import { EMAIL } from '../lib/site';

export const SITE_URL = 'https://aerion.example';

export const abs = (path: string) => new URL(path, SITE_URL).href.replace(/\/$/, '');
/** og image slug for a path: / → home, /work/smile-dental → work-smile-dental */
export const ogSlug = (path: string) =>
  path === '/' || path === '' ? 'home' : path.replace(/^\//, '').replace(/\//g, '-');

type Ld = Record<string, unknown>;
const ctx = 'https://schema.org';
/** FA §1.3: all of India, remotely */
const areaServed = { '@type': 'Country', name: 'India' };
const founder = founders.founders.map((f) => ({ '@type': 'Person', name: f.name }));

/** On every page (§18). Never a legalName with a company-type suffix (§0.3). */
export const organizationLd = (): Ld => ({
  '@context': ctx,
  '@type': 'Organization',
  '@id': `${SITE_URL}/#org`,
  name: 'AERION',
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  founder,
  email: EMAIL,
  areaServed,
});

const prices = pricing.BASE;
const priceRange = `₹${Math.min(...prices).toLocaleString('en-IN')}–₹${Math.max(...prices).toLocaleString('en-IN')}`;

/** Home and verticals (§18): no address, telephone or opening hours (FA §5). */
export const professionalServiceLd = (path: string): Ld => ({
  '@context': ctx,
  '@type': 'ProfessionalService',
  '@id': `${SITE_URL}/#service`,
  name: 'AERION',
  url: abs(path),
  image: `${SITE_URL}/og/home.png`,
  parentOrganization: { '@id': `${SITE_URL}/#org` },
  founder,
  email: EMAIL,
  priceRange,
  areaServed,
});

/** About (§18): one Person per founder, name and job title from content/founders.json */
export const foundersLd = (): Ld[] =>
  founders.founders.map((f) => ({
    '@context': ctx,
    '@type': 'Person',
    name: f.name,
    jobTitle: f.designation,
    worksFor: { '@id': `${SITE_URL}/#org` },
  }));

/** Pricing (§18): one Service with an Offer per package; prices from pricing.json. */
export const pricingLd = (): Ld => ({
  '@context': ctx,
  '@type': 'Service',
  name: 'Websites, Google Business Profile and WhatsApp booking',
  provider: { '@id': `${SITE_URL}/#org` },
  areaServed,
  url: abs('/pricing'),
  offers: pricing.NAMES.other.map((name, i) => ({
    '@type': 'Offer',
    name,
    price: prices[i],
    priceCurrency: 'INR',
    url: abs('/pricing'),
  })),
});

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
export const faqLd = (items: { q: string; a: string }[]): Ld => ({
  '@context': ctx,
  '@type': 'FAQPage',
  mainEntity: items.map((f) => ({
    '@type': 'Question',
    name: plain(f.q),
    acceptedAnswer: { '@type': 'Answer', text: plain(f.a) },
  })),
});

/** `</script>` can't end the block early */
export const ldJson = (ld: Ld) => JSON.stringify(ld).replace(/</g, '\\u003c');
