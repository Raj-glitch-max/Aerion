/**
 * Site-wide facts and navigation. Everything in [brackets] is a founder fact not yet supplied
 * (§19): render as is, never invent. Tracked in docs/LAUNCH_CHECKLIST.md.
 */
import home from '../../content/home.json';
import { WA_BASE } from '../lib/wa';

export const CONTACT = {
  waHref: WA_BASE,
  telHref: 'tel:+91XXXXXXXXXX',
  phoneLabel: '+91 [phone]',
  emailHref: 'mailto:[email]',
  emailLabel: '[email]',
  hours: 'Mon–Sat, 10 am–7 pm',
  founders: ['[Founder A]', '[Founder B]'] as const,
} as const;

/** Page keys drive the nav's active state and per-page CTA rules (§7.2). */
export type PageKey =
  | 'home'
  | 'pricing'
  | 'clinics'
  | 'coaching-institutes'
  | 'whatsapp-automation'
  | 'work'
  | 'free-audit'
  | 'about'
  | 'contact'
  | 'legal'
  | '404'
  | 'dev';

export const SOLUTION_PAGES: PageKey[] = ['clinics', 'coaching-institutes', 'whatsapp-automation'];

export const NAV_LINKS: { label: string; href: string; key: PageKey }[] = [
  { label: 'Pricing', href: '/pricing', key: 'pricing' },
  { label: 'Work', href: '/work', key: 'work' },
  { label: 'Free audit', href: '/free-audit', key: 'free-audit' },
  { label: 'About', href: '/about', key: 'about' },
];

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
  { label: 'Pricing', href: '/pricing' },
  { label: 'Work', href: '/work' },
  { label: 'Free audit', href: '/free-audit' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

/** §7.22 footer columns */
export const FOOTER_COLS: { head: string; links: { label: string; href: string }[] }[] = [
  {
    head: 'Solutions',
    links: [
      { label: 'Clinics', href: '/clinics' },
      { label: 'Coaching institutes', href: '/coaching-institutes' },
      { label: 'WhatsApp automation', href: '/whatsapp-automation' },
      { label: 'Pricing', href: '/pricing' },
    ],
  },
  {
    head: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Work', href: '/work' },
      { label: 'Free audit', href: '/free-audit' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    head: 'Legal',
    links: [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Terms', href: '/terms' },
      { label: 'Refund & cancellation', href: '/refund-policy' },
      { label: 'Grievance contact', href: '/grievance' },
    ],
  },
  {
    head: 'Contact',
    links: [
      { label: 'WhatsApp', href: CONTACT.waHref },
      { label: CONTACT.phoneLabel, href: CONTACT.telHref },
      { label: CONTACT.emailLabel, href: CONTACT.emailHref },
    ],
  },
];

/** §12.11 / §14.5 founders. Every value is a [placeholder] until supplied (§19). A link whose
 *  href doesn't start with http renders as visible placeholder text, never as a dead link. */
export const FOUNDERS = [
  {
    name: '[Founder A]',
    role: 'CO-FOUNDER · ENGINEERING',
    line: 'Builds and ships every site.',
    /** /about (§14.5): the longer role and bio from design/About.dc.html */
    roleLong: 'CO-FOUNDER · ENGINEERING',
    bio: "Builds and ships every site. [Two or three lines: background, what you've built before, why you care about local business.]",
    slot: 'Founder A portrait',
    photo: '',
    links: [
      { label: 'LinkedIn', href: '[link]' },
      { label: 'GitHub', href: '[link]' },
    ],
  },
  {
    name: '[Founder B]',
    role: 'CO-FOUNDER · AUTOMATION',
    line: 'Runs automation and your monthly care.',
    roleLong: 'CO-FOUNDER · AUTOMATION AND CARE',
    bio: "Runs automation and your monthly care. [Two or three lines: background, what you've built before, why you care about local business.]",
    slot: 'Founder B portrait',
    photo: '',
    links: [
      { label: 'LinkedIn', href: '[link]' },
      { label: 'GitHub', href: '[link]' },
    ],
  },
];

/** §7.17 / §12.8 / §14.5 the four steps, shared by home 08 and /about 04. */
export const HOW_STEPS = [
  {
    n: '01',
    when: 'DAY 0',
    title: 'Free audit',
    body: 'We check your Google profile, website and WhatsApp setup and send a one-page report.',
  },
  {
    n: '02',
    when: 'WITHIN 24 HOURS',
    title: 'Fixed quote',
    body: 'One price, written scope, no hidden extras. 50% to start.',
  },
  {
    n: '03',
    when: 'DAY 1–7',
    title: 'Live in 7 days',
    body: 'We build, you review once, we launch. The balance is due on launch.',
  },
  {
    n: '04',
    when: 'EVERY MONTH',
    title: 'Care',
    body: 'Updates, backups, reminders running, and a one-page report.',
  },
];
