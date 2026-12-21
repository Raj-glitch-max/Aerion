/**
 * §14.1 one template, data blocks in content/verticals.json → V. Adding a vertical means adding
 * its data block there and one entry here (route, page key, metadata, WhatsApp text).
 */
import verticals from '../../content/verticals.json';
import { WA_TEXT } from '../lib/wa';
import type { PageKey } from './site';

export type VKey = keyof typeof verticals.V;
export type Vertical = (typeof verticals.V)[VKey];

export const VERTICAL_PAGES: {
  key: VKey;
  slug: string;
  page: PageKey;
  title: string;
  description: string;
  wa: string;
}[] = [
  {
    key: 'clinic',
    slug: 'clinics',
    page: 'clinics',
    title: 'Clinics — AERION | Pune',
    description:
      'A fast clinic website, a Google profile that shows up in near-me searches, and WhatsApp booking with automatic reminders for Pune clinics. Live in 7 days.',
    wa: WA_TEXT.clinic,
  },
  {
    key: 'coaching',
    slug: 'coaching-institutes',
    page: 'coaching-institutes',
    title: 'Coaching institutes — AERION | Pune',
    description:
      'Batch pages, a Google profile that parents find, and WhatsApp demo-class booking with fee reminders for coaching institutes in Pune. Live in 7 days.',
    wa: WA_TEXT.coaching,
  },
];

export const V = verticals.V;
