/**
 * §14.3 Work data: PROJECTS from content/work.json plus a slug per project (from its title:
 * smile-dental, example-classes, align-physio, smile-dental-assistant), its CTA noun, and the
 * case-study copy. Only Smile Dental has written case-study copy (design/CaseStudy.dc.html). The
 * other concepts have none, so their pages leave the reading sections out instead of showing
 * placeholders (AERION_FINAL_ANSWERS.md rule 1, D-097).
 */
import work from '../../content/work.json' with { type: 'json' };
import { slug } from '../lib/format';

export type Project = (typeof work.PROJECTS)[number];
/** the /work H1: text, the serif accent, text */
export const WORK_HERO = work.HERO;

/** A case study H1: "Name." or "Name, *the rest.*", the part after the first comma as the accent. */
export const caseHeadline = (title: string) => {
  const [head, ...tail] = title.split(', ');
  return tail.length
    ? { h1a: `${head}, `, h1acc: `${tail.join(', ')}.`, h1b: '' }
    : { h1a: `${head}.`, h1acc: '', h1b: '' };
};
export const FILTERS = work.FILTERS;

export interface Flow {
  name: string;
  /** [from, text] pairs; ✓ is drawn as an icon */
  chat: ['me' | 'bot', string][];
  lead: string;
}
export interface CaseStudy {
  tags: string[];
  /** the meta description: only what this page shows */
  desc: string;
  lead: string;
  noun: string;
  /** reading sections: only where written copy exists */
  business?: string;
  problem?: string;
  built?: string;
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
  desc: 'Smile Dental, a clinic concept build by AERION: the website next to a typical starting point, and the WhatsApp booking flow. It is not a real client.',
  lead: "A two-doctor dental clinic we invented to show what a clinic's website, Google profile and WhatsApp booking look like together, end to end.",
  noun: 'clinic',
  business:
    'Smile Dental is a concept: two dentists, one chair each, a receptionist, and a street-facing clinic. Most patients live within three kilometres and find a dentist by searching on their phone.',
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

/** "a clinic", "an institute" */
const article = (noun: string) => `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`;

/** a concept without written case-study copy: its lead says only what the concept is */
const concept = (tags: string[], noun: string, what: string, desc: string): CaseStudy => ({
  tags,
  desc,
  lead: `A ${what} we invented to show what ${article(noun)}'s website, Google profile and WhatsApp booking look like together.`,
  noun,
});

/** case-study copy by project title */
const CASES: Record<string, CaseStudy> = {
  'Smile Dental': SMILE,
  'Example Classes': concept(
    ['CONCEPT PROJECT', 'COACHING'],
    'institute',
    'coaching institute',
    'Example Classes, a coaching concept build by AERION: the website next to a typical starting point, and the stack behind it. It is not a real client.',
  ),
  'Align Physio': concept(
    ['CONCEPT PROJECT', 'PHYSIOTHERAPY'],
    'clinic',
    'physiotherapy clinic',
    'Align Physio, a physiotherapy concept build by AERION: the website next to a typical starting point, and the stack behind it. Not a real client.',
  ),
  'Smile Dental assistant': {
    tags: ['CONCEPT PROJECT', 'WHATSAPP AUTOMATION'],
    desc: 'Smile Dental assistant, a WhatsApp concept build by AERION: a booking from the first message to the confirmed slot. It is not a real client.',
    lead: 'The WhatsApp assistant from the Smile Dental concept: it books, reminds and asks for reviews.',
    noun: 'business',
    flow: SMILE_FLOW,
  },
};

export const PROJECTS = work.PROJECTS.map((p) => {
  const cs = CASES[p.title];
  if (!cs) throw new Error(`no case study entry for ${p.title}`);
  return { ...p, slug: slug(p.title), cs };
});
export type WorkProject = (typeof PROJECTS)[number];

/** Filter key for the URL (?f=clinics) */
export const filterKey = (f: string): string => f.toLowerCase();
