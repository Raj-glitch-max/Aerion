/**
 * Navigation and shared page data. Facts (email, status line, area) live in content/site.json and
 * are read through src/lib/site.ts; founders come from content/founders.json (FA §1.1).
 */
import home from '../../content/home.json';
import site from '../../content/site.json' with { type: 'json' };
import founders from '../../content/founders.json' with { type: 'json' };
import { contactEmail } from '../lib/emails';

/** Page keys drive the nav's active state and per-page CTA rules (§7.2). */
export type PageKey =
  | 'home'
  | 'clinics'
  | 'coaching-institutes'
  | 'whatsapp-automation'
  | 'work'
  | 'free-audit'
  | 'about'
  | 'careers'
  | 'contact'
  | 'legal'
  | '404'
  | 'dev';

export const SOLUTION_PAGES: PageKey[] = ['clinics', 'coaching-institutes', 'whatsapp-automation'];

/** §7.2 nav: Solutions ▾ · Work · About · Careers · Contact, then the audit button. */
export const NAV_LINKS: { label: string; href: string; key: PageKey }[] = site.nav.links
  .filter((l): l is { label: string; href: string } => 'href' in l && typeof l.href === 'string')
  .map((l) => ({ label: l.label, href: l.href, key: l.href.slice(1) as PageKey }));
export const NAV_CTA = site.nav.cta;
export const ACTION_BAR = site.mobileActionBar;

const tab = (name: string) => home.TABS.find((t) => t.name === name)?.h ?? '';

/** §7.2 mega panel: five compartments in this order. Lines reuse existing copy (D-025). */
export const MEGA: { title: string; line: string; href: string; thumb: string }[] = [
  { title: 'Clinics', line: tab('Clinics'), href: '/clinics', thumb: 'clinic' },
  {
    title: 'Coaching institutes',
    line: tab('Coaching institutes'),
    href: '/coaching-institutes',
    thumb: 'coaching',
  },
  {
    title: 'Restaurants',
    line: tab('Restaurants'),
    href: '/contact?topic=restaurants',
    thumb: 'restaurant',
  },
  {
    title: 'Local services',
    line: tab('Local services'),
    href: '/contact?topic=services',
    thumb: 'services',
  },
  {
    title: 'WhatsApp automation',
    line: 'Your WhatsApp, answering at 11 pm.',
    href: '/whatsapp-automation',
    thumb: 'whatsapp',
  },
];

/** §7.3 mobile menu links */
export const MOBILE_LINKS: { label: string; href: string }[] = [
  { label: 'Clinics', href: '/clinics' },
  { label: 'Coaching institutes', href: '/coaching-institutes' },
  { label: 'WhatsApp automation', href: '/whatsapp-automation' },
  { label: 'Work', href: '/work' },
  { label: 'Free audit', href: '/free-audit' },
  { label: 'About', href: '/about' },
  { label: 'Careers', href: '/careers' },
  { label: 'Contact', href: '/contact' },
];

/** A page's name as the menus give it: menuLabel('/work') → 'Work'. */
export const menuLabel = (href: string): string => {
  const l = MOBILE_LINKS.find((x) => x.href === href)?.label;
  if (!l) throw new Error(`no menu label for ${href}`);
  return l;
};

/**
 * §7.22 footer columns (content/site.json). The Contact column lists the business email once it
 * is set (Release 2 §5.1), then the contact form.
 */
export const FOOTER_COLS: {
  head: string;
  email?: string;
  links: { label: string; href: string }[];
}[] = site.footer.columns.map((c) => ({
  head: c.h,
  ...('email' in c && c.email && contactEmail ? { email: contactEmail } : {}),
  links: c.links.map(([label, href]) => ({ label: label ?? '', href: href ?? '' })),
}));

/** §12.11 / §14.5 founders (content/founders.json), verbatim. */
export const FOUNDERS = founders.founders;
export const FOUNDER_SPLIT = founders.split;

/** §7.17 / §12.8 / §14.5 the four steps, shared by home 08 and /about 04. */
export const HOW_STEPS: { n: string; when?: string; title: string; body: string }[] = [
  {
    n: '01',
    title: 'Audit',
    body: 'We check your Google profile, website and WhatsApp setup and email you a one-page report within 24 hours.',
  },
  {
    n: '02',
    title: 'Proposal',
    body: 'We talk through what you need, then send a written proposal with scope, timeline and fees. Nothing starts until you agree to it.',
  },
  {
    n: '03',
    title: 'Build',
    body: 'We build it, you review it once, and we launch when you approve.',
  },
  {
    n: '04',
    title: 'Support',
    body: 'After launch we can keep it running: updates, backups, checks on the reminders and a short monthly report. What this covers is agreed in your proposal.',
  },
];
