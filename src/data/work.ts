/**
 * §14.3 Work data: PROJECTS from content/work.json plus a slug per project, its CTA noun, and the
 * case-study copy. Only Smile Dental has written case-study copy (design/CaseStudy.dc.html); the
 * other concepts render `[placeholders]` until the founders write them (§19, D-087).
 */
import work from '../../content/work.json' with { type: 'json' };
import { slug } from '../lib/format';

export type Project = (typeof work.PROJECTS)[number];
export const FILTERS = work.FILTERS;

export interface Flow {
  name: string;
  /** [from, text] pairs; ✓ is drawn as an icon */
  chat: ['me' | 'bot', string][];
  lead: string;
}
export interface CaseStudy {
  tags: string[];
  lead: string;
  noun: string;
  business: string;
  problem: string;
  built: string;
  /** annotated screenshot (Smile Dental only) */
  notes?: string[];
  flow?: Flow;
}

const SMILE_FLOW: Flow = {
  name: 'Smile Dental',
  lead: "Doctor, day, slot, confirmed. The booking lands in the clinic's Google Sheet, and the reminder is scheduled automatically.",
  chat: [
    ['bot', 'Namaste! How can I help?'],
    ['me', 'Book appointment'],
    ['bot', 'Which doctor would you like to see?'],
    ['me', 'Dr. Mehta'],
    ['bot', 'Saturday slots: 10:30 · 11:30 · 5:00'],
    ['me', '11:30'],
    ['bot', "Confirmed ✓ Saturday 11:30 with Dr. Mehta. We'll remind you a day before."],
  ],
};

const SMILE: CaseStudy = {
  tags: ['CONCEPT PROJECT', 'CLINIC', 'WHATSAPP BOOKING'],
  lead: 'A two-doctor dental clinic we invented to show what a 7-day Clinic Growth Kit looks like, end to end.',
  noun: 'clinic',
  business:
    'Smile Dental is a concept: two dentists, one chair each, a receptionist, and a street-facing clinic in Kothrud. Most patients live within three kilometres and find a dentist by searching on their phone.',
  problem:
    'We modelled the problems we hear most from clinic owners. The Google profile had old timings. There was no website, so patients called, and reception missed calls during OPD hours. Booked patients sometimes never showed up, because nobody reminded them.',
  built:
    'A five-page site, a cleaned-up Google profile, and a WhatsApp assistant that books, reminds and asks for reviews. The numbers on the screenshot match the notes below it.',
  notes: [
    'Each doctor has a profile with their own hours.',
    '"Open today" reads from the same hours as the Google profile.',
    'Directions use a landmark patients already know.',
    'One booking button, on every page, opening WhatsApp.',
  ],
  flow: SMILE_FLOW,
};

const PLACEHOLDER = (what: string) => `[${what}: the founders write this for the concept build.]`;

const pending = (tags: string[], noun: string): CaseStudy => ({
  tags,
  lead: PLACEHOLDER('One-line summary'),
  noun,
  business: PLACEHOLDER('The business'),
  problem: PLACEHOLDER('The problem'),
  built: PLACEHOLDER('What we built'),
});

/** case-study copy by project name */
const CASES: Record<string, CaseStudy> = {
  'Smile Dental': SMILE,
  '[Name] Classes': pending(['CONCEPT PROJECT', 'COACHING'], 'institute'),
  'Align Physio': pending(['CONCEPT PROJECT', 'PHYSIOTHERAPY'], 'clinic'),
  'WhatsApp · Smile Dental': {
    ...pending(['CONCEPT PROJECT', 'WHATSAPP AUTOMATION'], 'business'),
    flow: SMILE_FLOW,
  },
};

export const PROJECTS = work.PROJECTS.map((p) => {
  const cs = CASES[p.name];
  if (!cs) throw new Error(`no case study entry for ${p.name}`);
  return { ...p, slug: slug(p.name), cs };
});
export type WorkProject = (typeof PROJECTS)[number];

/** Filter key for the URL (?f=clinics) */
export const filterKey = (f: string): string => f.toLowerCase();
