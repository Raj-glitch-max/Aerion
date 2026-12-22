/**
 * Release 2 §4.4 /llms.txt, built from the content the pages render: what AERION does, who it is
 * for, the pages with absolute URLs, how to start, and the sign-off. No prices, packages or day
 * counts. Contact is the forms, and the business email once it is set (Release 2 §5.1). The careers
 * address is for applications.
 */
import type { APIRoute } from 'astro';
import about from '@content/about.json' with { type: 'json' };
import contact from '@content/contact.json' with { type: 'json' };
import audit from '@content/free-audit.json' with { type: 'json' };
import careers from '@content/careers.json' with { type: 'json' };
import { HERO as WA } from '../components/sections/wa/data';
import { FOOTER_COLS, menuLabel } from '../data/site';
import { V, VERTICAL_PAGES } from '../data/verticals';
import { WORK_HERO } from '../data/work';
import { careersEmail, contactEmail } from '../lib/emails';
import { AREA_SERVED, SIGNOFF, SITE, STATUS_LINE, abs } from '../lib/site';

const link = (href: string, label = menuLabel(href), note = '') =>
  `- [${label}](${abs(href)})${note ? `: ${note}` : ''}`;
const column = (head: string) => FOOTER_COLS.find((c) => c.head === head)?.links ?? [];
const legal = column('Legal');
const contactForm = column('Contact').find((l) => l.href === '/contact')?.label;
const [intro = '', more = ''] = about.hero.paras;
const apply = careers.openApplication;

export const GET: APIRoute = () => {
  const body = [
    `# ${SITE.name}`,
    `> ${intro}`,
    `## What ${SITE.name} does\n${more}\n\n${STATUS_LINE}`,
    [
      '## Who it is for',
      AREA_SERVED,
      '',
      ...VERTICAL_PAGES.map((p) => link(`/${p.slug}`, undefined, V[p.key].hero.en.lead)),
    ].join('\n'),
    [
      '## Pages',
      link('/', SITE.name),
      ...VERTICAL_PAGES.map((p) => link(`/${p.slug}`)),
      link('/whatsapp-automation', undefined, WA.lead),
      link('/work', undefined, WORK_HERO.lead),
      link('/free-audit'),
      link('/about'),
      link('/contact'),
      ...legal.map((l) => link(l.href, l.label)),
    ].join('\n'),
    [
      '## How to start',
      link('/free-audit', undefined, audit.COPY.lead),
      link('/contact', contactForm, contactEmail ? contact.hero.lead : contact.hero.leadForm),
      ...(contactEmail ? [`- Email: ${contactEmail}`] : []),
    ].join('\n'),
    [
      '## Careers',
      link('/careers', undefined, careers.hero.lead),
      link(`/careers/${apply.slug}`, apply.title, apply.summary),
      `- Email: ${careersEmail}`,
    ].join('\n'),
    SIGNOFF,
  ].join('\n\n');
  return new Response(`${body}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
