/**
 * Release 2 §4.2: one share image per page, rendered at build time by
 * src/pages/og/[...slug].png.ts. Each headline is the page's own H1, read from the source the page
 * renders it from, with its serif accent; `\n` is the H1's line break. The eyebrow is the page's
 * name as the menus give it. Legal pages, the 404 and anything unlisted use `default`.
 */
import home from '@content/home.json';
import about from '@content/about.json' with { type: 'json' };
import contact from '@content/contact.json' with { type: 'json' };
import audit from '@content/free-audit.json' with { type: 'json' };
import careers from '@content/careers.json' with { type: 'json' };
import { HERO as WA } from '../components/sections/wa/data';
import { menuLabel as label } from './site';
import { V, VERTICAL_PAGES } from './verticals';
import { PROJECTS, WORK_HERO, caseHeadline } from './work';

/** text before the serif accent, the accent, text after */
export interface Headline {
  a: string;
  acc: string;
  b: string;
}

export interface Share {
  /** /og/<slug>.png */
  slug: string;
  /** the page it belongs to; null for the default image */
  path: string | null;
  label: string;
  headline: Headline;
  /** a headline nobody can shorten here (a role's title) gets a smaller size instead of an error */
  fit?: boolean;
}

/** the H1 as one line of plain text (og:image:alt); `\s` covers the line break and nbsp */
export const plainHeadline = (h: Headline) => `${h.a}${h.acc}${h.b}`.replace(/\s+/g, ' ').trim();

const parts = (h: { h1a: string; h1acc: string; h1b: string }): Headline => ({
  a: h.h1a,
  acc: h.h1acc,
  b: h.h1b,
});
/** first line, a break, then the second line with its accent (Home and vertical heroes) */
const twoLines = (h: { h1a: string; h1b: string; acc: string; h1c: string }): Headline => ({
  a: `${h.h1a}\n${h.h1b}`,
  acc: h.acc,
  b: h.h1c,
});

const HOME: Headline = twoLines(home.HERO);

export const SHARES: Share[] = [
  { slug: 'home', path: '/', label: home.HERO.eyebrow, headline: HOME },
  ...VERTICAL_PAGES.map((p) => ({
    slug: p.slug,
    path: `/${p.slug}`,
    label: label(`/${p.slug}`),
    headline: twoLines(V[p.key].hero.en),
  })),
  {
    slug: 'whatsapp-automation',
    path: '/whatsapp-automation',
    label: label('/whatsapp-automation'),
    // `keep` never breaks across lines on the page, so its spaces are non-breaking here
    headline: { a: WA.h1.a, acc: WA.h1.acc, b: `${WA.h1.b}${WA.h1.keep.replace(/ /g, '\u00a0')}` },
  },
  { slug: 'about', path: '/about', label: label('/about'), headline: parts(about.hero) },
  { slug: 'work', path: '/work', label: label('/work'), headline: parts(WORK_HERO) },
  ...PROJECTS.map((p) => ({
    slug: `work-${p.slug}`,
    path: `/work/${p.slug}`,
    label: label('/work'),
    headline: parts(caseHeadline(p.title)),
  })),
  {
    slug: 'careers',
    path: '/careers',
    label: careers.hero.eyebrow,
    headline: parts(careers.hero),
  },
  {
    slug: 'careers-open-application',
    path: `/careers/${careers.openApplication.slug}`,
    label: careers.hero.eyebrow,
    headline: { a: careers.openApplication.title, acc: '', b: '' },
  },
  { slug: 'contact', path: '/contact', label: label('/contact'), headline: parts(contact.hero) },
  {
    slug: 'free-audit',
    path: '/free-audit',
    label: label('/free-audit'),
    headline: parts(audit.COPY),
  },
  { slug: 'default', path: null, label: home.HERO.eyebrow, headline: HOME },
];

/** The share image for a page path: its own, or the default one. */
export const shareFor = (path: string): Share =>
  SHARES.find((s) => s.path === path) ?? (SHARES.find((s) => s.slug === 'default') as Share);
