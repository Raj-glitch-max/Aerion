/**
 * §18 SEO data. Every absolute URL comes from `SITE_URL` (src/lib/site.ts, Release 2 §4.1).
 */
import founders from '@content/founders.json' with { type: 'json' };
import { contactEmail } from '../lib/emails';
import { SITE_URL, abs } from '../lib/site';

export { SITE_URL, abs };

type Ld = Record<string, unknown>;
const ctx = 'https://schema.org';
/** FA §1.3: all of India, remotely */
const areaServed = { '@type': 'Country', name: 'India' };
/** Release 2 §4.4: each founder by name and job title only */
const founder = founders.founders.map((f) => ({
  '@type': 'Person',
  name: f.name,
  jobTitle: f.designation,
}));

/**
 * On every page (§18). Never a legalName with a company-type suffix (§0.3). The business email
 * and its customer-service contact point only once the email is set (Release 2 §5.1).
 */
export const organizationLd = (): Ld => ({
  '@context': ctx,
  '@type': 'Organization',
  '@id': `${SITE_URL}/#org`,
  name: 'AERION',
  url: abs('/'),
  logo: abs('/icon-512.png'),
  founder,
  ...(contactEmail
    ? {
        email: contactEmail,
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          email: contactEmail,
          areaServed,
        },
      }
    : {}),
  areaServed,
});

/** Release 2 §4.4: the site itself, published by the Organization; on every page beside it */
export const websiteLd = (): Ld => ({
  '@context': ctx,
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: 'AERION',
  url: abs('/'),
  publisher: { '@id': `${SITE_URL}/#org` },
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
