/**
 * Release 2 §3: a role as plain types and functions, with no Astro imports, so the collection, the
 * pages, the structured data and the tests share them.
 */
import careers from '../../content/careers.json' with { type: 'json' };
import type { Ask } from './careers-schema';

export const ROLE_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract'] as const;
export type RoleType = (typeof ROLE_TYPES)[number];

export interface RoleData {
  title: string;
  team: string;
  type: RoleType;
  location: string;
  posted: Date;
  closes?: Date | undefined;
  summary: string;
  reportsTo?: string | undefined;
  compensation?: string | undefined;
  duration?: string | undefined;
  openings?: string | undefined;
  experience?: string | undefined;
}

/** "Unpaid …", which the list says too; an amount stays on the role's own page. */
export const unpaid = (r: RoleData): string | undefined =>
  /^unpaid\b/i.test(r.compensation ?? '') ? r.compensation : undefined;

/** What the form of this role asks for: an internship is for students, and an unpaid one says so. */
export const roleAsks = (r: RoleData): Ask[] => [
  ...(r.type === 'Internship' ? (['student'] as const) : []),
  ...(unpaid(r) ? (['unpaid'] as const) : []),
];

/** a front matter date as YYYY-MM-DD (YAML reads a date as midnight UTC) */
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
/** the date in India, as YYYY-MM-DD */
const indiaDay = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
/** §3.2: a role stays up through its closing day and is left out of any later build */
export const isOpen = (closes: Date | undefined, now: Date): boolean =>
  !closes || isoDay(closes) >= indiaDay(now);

/** 22 December 2026, as the legal pages write it */
const longDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export interface Fact {
  label: string;
  value: string;
  /** what the job pays: marked in the page, because the site shows no other amount (§2.7) */
  pay?: true;
}
/** §3.3 the facts row and the card; the optional ones only when the role has them. */
export const roleFacts = (r: RoleData): Fact[] => {
  const l = careers.role.factLabels;
  const all: [string, string | undefined, true?][] = [
    [l.team, r.team],
    [l.type, r.type],
    [l.location, r.location],
    [l.duration, r.duration],
    [l.openings, r.openings],
    [l.experience, r.experience],
    [l.posted, longDate.format(r.posted)],
    [l.reportsTo, r.reportsTo],
    [l.compensation, r.compensation, true],
  ];
  return all.flatMap(([label, value, pay]) =>
    value ? [{ label, value, ...(pay ? { pay } : {}) }] : [],
  );
};

const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
/** §4.2: the role in its own words, 110 to 160 characters wherever they allow it */
export const roleDescription = (r: RoleData): string => {
  const summary = sentence(r.summary);
  const named = `${r.title} at AERION. ${summary}`;
  const facts = `${named} ${r.type}. ${sentence(r.location)}`;
  const all = [`${facts} ${careers.process.steps[0]?.[2] ?? ''}`, facts, named, summary];
  return (
    all.find((d) => d.length <= 160) ?? `${summary.slice(0, 159).replace(/[\s,;:]+\S*$/, '')}…`
  );
};
