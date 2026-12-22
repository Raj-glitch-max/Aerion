/**
 * §18 SEO data. Every absolute URL comes from `SITE_URL` (src/lib/site.ts, Release 2 §4.1).
 */
import founders from '@content/founders.json' with { type: 'json' };
import { isoDay, type RoleData, type RoleType } from '../lib/careers';
import { careersEmail, contactEmail } from '../lib/emails';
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

const contactPoint = (contactType: string, email: string): Ld => ({
  '@type': 'ContactPoint',
  contactType,
  email,
  areaServed,
});

/**
 * On every page (§18). Never a legalName with a company-type suffix (§0.3). The business email
 * and its customer-service contact point only once the email is set (Release 2 §5.1); the careers
 * address on /careers (§3.7).
 */
export const organizationLd = (recruiting = false): Ld => ({
  '@context': ctx,
  '@type': 'Organization',
  '@id': `${SITE_URL}/#org`,
  name: 'AERION',
  url: abs('/'),
  logo: abs('/icon-512.png'),
  founder,
  ...(contactEmail ? { email: contactEmail } : {}),
  ...(contactEmail || recruiting
    ? {
        contactPoint: [
          ...(contactEmail ? [contactPoint('customer service', contactEmail)] : []),
          ...(recruiting ? [contactPoint('recruitment', careersEmail)] : []),
        ],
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

const EMPLOYMENT: Record<RoleType, string> = {
  'Full-time': 'FULL_TIME',
  'Part-time': 'PART_TIME',
  Internship: 'INTERN',
  Contract: 'CONTRACTOR',
};
/**
 * Release 2 §3.7: a published role, on its own page, for job search engines. No salary and no
 * address: the work is remote, from anywhere in India. The Worker's list of open roles is read
 * from here too (src/integrations/roles.mjs).
 */
export const jobPostingLd = (slug: string, role: RoleData, html: string): Ld => ({
  '@context': ctx,
  '@type': 'JobPosting',
  title: role.title,
  description: html,
  identifier: { '@type': 'PropertyValue', name: 'AERION', value: slug },
  datePosted: isoDay(role.posted),
  // open through its closing day in India
  ...(role.closes ? { validThrough: `${isoDay(role.closes)}T23:59:59+05:30` } : {}),
  employmentType: EMPLOYMENT[role.type],
  hiringOrganization: {
    '@type': 'Organization',
    name: 'AERION',
    sameAs: SITE_URL,
    logo: abs('/icon-512.png'),
  },
  jobLocationType: 'TELECOMMUTE',
  applicantLocationRequirements: areaServed,
  directApply: true,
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
