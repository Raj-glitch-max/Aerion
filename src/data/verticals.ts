/**
 * §14.1 one template, data blocks in content/verticals.json → V. Adding a vertical means adding
 * its data block there and one entry here (route, page key, metadata, concept build link).
 */
import verticals from '../../content/verticals.json';
import type { PageKey } from './site';

export type VKey = keyof typeof verticals.V;
export type Vertical = (typeof verticals.V)[VKey];

export const VERTICAL_PAGES: {
  key: VKey;
  slug: string;
  page: PageKey;
  title: string;
  description: string;
  /** the hero's secondary button: the matching concept build */
  secondaryHref: string;
}[] = [
  {
    key: 'clinic',
    slug: 'clinics',
    page: 'clinics',
    title: 'Clinics — AERION',
    description:
      'A fast clinic website, a Google profile that shows up in near-me searches, and WhatsApp booking with automatic reminders for clinics across India.',
    secondaryHref: '/work/smile-dental',
  },
  {
    key: 'coaching',
    slug: 'coaching-institutes',
    page: 'coaching-institutes',
    title: 'Coaching institutes — AERION',
    description:
      'Batch pages, a Google profile that parents find, and WhatsApp demo-class booking with fee reminders, for coaching institutes and classes across India.',
    secondaryHref: '/work/example-classes',
  },
];

export const V = verticals.V;
