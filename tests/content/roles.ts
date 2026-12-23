import { expect } from '@playwright/test';
import { SITE_URL, abs } from '../../src/lib/site';

// Release 2 §3.2, §3.7: what every role page must be, in the build that ships and in the preview.

/** what a role's Markdown may become; its page keeps a single H1 */
const BODY_TAGS = ['a', 'em', 'h2', 'h3', 'li', 'ol', 'p', 'strong', 'ul'];
const tagsIn = (html: string) => new Set([...html.matchAll(/<([a-z][a-z0-9]*)/g)].map((m) => m[1]));
const decode = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

type Ld = Record<string, unknown>;
export const jobPostings = (html: string): Ld[] =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1] ?? '{}') as Ld)
    .filter((ld) => ld['@type'] === 'JobPosting');

export function expectRolePage(html: string, slug: string): void {
  const title = decode(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]+>/g, '') ?? '').trim();
  expect(title, slug).not.toBe('');

  const [job, ...more] = jobPostings(html);
  expect(more, slug).toEqual([]);
  const closes = job?.['validThrough'];
  expect(job, slug).toEqual({
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title,
    description: job?.['description'],
    identifier: { '@type': 'PropertyValue', name: 'AERION', value: slug },
    datePosted: job?.['datePosted'],
    ...(closes === undefined ? {} : { validThrough: closes }),
    employmentType: job?.['employmentType'],
    // no salary and no street address, by the exact list of keys
    hiringOrganization: {
      '@type': 'Organization',
      name: 'AERION',
      sameAs: SITE_URL,
      logo: abs('/icon-512.png'),
    },
    jobLocationType: 'TELECOMMUTE',
    applicantLocationRequirements: { '@type': 'Country', name: 'India' },
    directApply: true,
  });
  expect(String(job?.['datePosted']), slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  if (closes !== undefined) expect(String(closes), slug).toMatch(/^\d{4}-\d{2}-\d{2}T23:59:59\+05:30$/);
  expect(['FULL_TIME', 'PART_TIME', 'INTERN', 'CONTRACTOR'], slug).toContain(job?.['employmentType']);

  // the description is the page's own text, as HTML, and nothing beyond the allowed tags
  const body = String(job?.['description']);
  expect(body, slug).toContain('<h2');
  expect([...tagsIn(body)].filter((t) => !BODY_TAGS.includes(t ?? '')), slug).toEqual([]);
  const words = (h: string) => decode(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  expect(words(html.replace(/<script[\s\S]*?<\/script>/g, '')), slug).toContain(words(body));
}
