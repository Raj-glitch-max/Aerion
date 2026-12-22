/**
 * Release 2 §3: a role as plain types and functions, with no Astro imports, so the collection, the
 * pages, the structured data and the tests share them.
 */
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
}

/** a front matter date as YYYY-MM-DD (YAML reads a date as midnight UTC) */
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
/** the date in India, as YYYY-MM-DD */
const indiaDay = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
/** §3.2: a role stays up through its closing day and is left out of any later build */
export const isOpen = (closes: Date | undefined, now: Date): boolean =>
  !closes || isoDay(closes) >= indiaDay(now);
