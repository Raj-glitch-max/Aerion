/**
 * Release 2 §3.4: the rules for a job application. The form (src/lib/careers/apply-form.ts) and the
 * Worker (worker/src/careers.ts) both use this module, so they cannot drift. It returns codes,
 * never prose: the text for each code is content/careers.json → form.errors.
 */
import { EMAIL_RE } from './email-rule';

/** the one address under /careers that takes applications without a published role */
export const OPEN_SLUG = 'open-application';
/** a field people never see; anything in it means a bot */
export const HONEYPOT = 'company_website';

export const NAME = { min: 2, max: 100 };
export const EMAIL_MAX = 254;
export const LINK_MAX = 300;
export const MESSAGE = { min: 40, max: 1500 };
/** city, college and course */
export const SHORT = { min: 2, max: 120 };
export const SKILLS = { min: 10, max: 1000 };
export const AVAILABILITY = { min: 3, max: 200 };
/** 2 MiB */
export const RESUME_MAX = 2_097_152;
/** the first bytes of a PDF: %PDF- */
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];
export const HEAD_BYTES = PDF.length;

/** in the order of the form */
export const FIELDS = [
  'role',
  'name',
  'email',
  'phone',
  'city',
  'college',
  'course',
  'year',
  'area',
  'link',
  'portfolio',
  'resume',
  'message',
  'skills',
  'availability',
  'unpaid',
  'consent',
] as const;
export type Field = (typeof FIELDS)[number];
export type Code =
  | 'name'
  | 'email'
  | 'phone'
  | 'city'
  | 'college'
  | 'course'
  | 'year'
  | 'area'
  | 'link'
  | 'needResumeOrLink'
  | 'needResume'
  | 'resumeType'
  | 'resumeSize'
  | 'messageShort'
  | 'messageLong'
  | 'skillsShort'
  | 'skillsLong'
  | 'availability'
  | 'unpaid'
  | 'consent'
  | 'rate'
  | 'generic';
export type Errors = Partial<Record<Field, Code>>;

/** What a role asks for beyond the basic form: a student's details, and that no pay is understood. */
export type Ask = 'student' | 'unpaid';

export interface Resume {
  size: number;
  /** the type the browser gives the file */
  type: string;
  /** its first bytes, at least `HEAD_BYTES` of them */
  head: Uint8Array;
}
export interface Application {
  role: string;
  name: string;
  email: string;
  area: string;
  link: string;
  message: string;
  consent: boolean;
  resume: Resume | null;
  /** only on a form that asks for a student's details */
  phone?: string;
  city?: string;
  college?: string;
  course?: string;
  year?: string;
  portfolio?: string;
  skills?: string;
  availability?: string;
  /** only on the form of an unpaid role */
  unpaid?: boolean;
}

/** length in characters as Postgres counts them, so an emoji is one and not two */
export const count = (v: string): number => [...v].length;

/** one line: control characters and runs of space become one space */
export const line = (v: string): string => v.replace(/[\s\p{Cc}]+/gu, ' ').trim();
/** several lines: browsers send CRLF, which would count a line break twice */
export const text = (v: string): string =>
  v
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n\t]/gu, '')
    .trim();
export const email = (v: string): string => line(v).toLowerCase();
/** digits, with the plus of a country code when there is one; spaces and punctuation go */
export const phone = (v: string): string => line(v).replace(/[\s().-]/g, '');
/** the address as a browser would open it, with nothing left that could break a line of the mail */
export const link = (v: string): string => {
  const raw = line(v);
  if (!raw) return '';
  try {
    return new URL(raw).href;
  } catch {
    return raw;
  }
};

const nameError = (v: string): Code | undefined => {
  const n = count(line(v));
  return n < NAME.min || n > NAME.max ? 'name' : undefined;
};
const emailError = (v: string): Code | undefined => {
  const e = email(v);
  return e.length > EMAIL_MAX || !EMAIL_RE.test(e) ? 'email' : undefined;
};
const within = (v: string | undefined, { min, max }: { min: number; max: number }): boolean => {
  const n = count(line(v ?? ''));
  return n >= min && n <= max;
};
const skillsError = (v = ''): Code | undefined => {
  const n = count(text(v));
  return n < SKILLS.min ? 'skillsShort' : n > SKILLS.max ? 'skillsLong' : undefined;
};
const linkError = (v: string): Code | undefined => {
  const href = link(v);
  if (!href) return undefined;
  try {
    const u = new URL(href);
    return u.protocol === 'https:' && u.hostname.includes('.') && href.length <= LINK_MAX
      ? undefined
      : 'link';
  } catch {
    return 'link';
  }
};
const messageError = (v: string): Code | undefined => {
  const n = count(text(v));
  return n < MESSAGE.min ? 'messageShort' : n > MESSAGE.max ? 'messageLong' : undefined;
};

/** Some systems do not know the type of a PDF and send none or a general one; its bytes decide. */
const PDF_TYPES = ['application/pdf', 'application/octet-stream', ''];
export const resumeError = (r: Resume): Code | undefined => {
  if (!PDF_TYPES.includes(r.type)) return 'resumeType';
  if (r.size > RESUME_MAX) return 'resumeSize';
  return PDF.every((b, i) => r.head[i] === b) ? undefined : 'resumeType';
};

export interface Lists {
  /** openApplication.areas */
  areas: readonly string[];
  /** published role slugs; the form leaves it out, because its role is fixed by the page */
  roles?: readonly string[];
  /** form.years, for the forms that ask for a student's details */
  years?: readonly string[];
  asks?: readonly Ask[];
}

/** Every field with a problem, and its code. An empty object means the application can be sent. */
export function validate(a: Application, lists: Lists): Errors {
  const open = a.role === OPEN_SLUG;
  const student = !open && !!lists.asks?.includes('student');
  const unpaid = !open && !!lists.asks?.includes('unpaid');
  const asked = (ok: boolean, code: Code) => (student && !ok ? code : undefined);
  const found: [Field, Code | undefined][] = [
    ['role', lists.roles && !open && !lists.roles.includes(a.role) ? 'generic' : undefined],
    ['name', nameError(a.name)],
    ['email', emailError(a.email)],
    ['phone', asked(/^\+?\d{10,15}$/.test(phone(a.phone ?? '')), 'phone')],
    ['city', asked(within(a.city, SHORT), 'city')],
    ['college', asked(within(a.college, SHORT), 'college')],
    ['course', asked(within(a.course, SHORT), 'course')],
    ['year', asked(!!lists.years?.includes(a.year ?? ''), 'year')],
    ['area', open && !lists.areas.includes(a.area) ? 'area' : undefined],
    [
      'link',
      linkError(a.link) ??
        (!student && !line(a.link) && !a.resume ? 'needResumeOrLink' : undefined),
    ],
    ['portfolio', student ? linkError(a.portfolio ?? '') : undefined],
    ['resume', a.resume ? resumeError(a.resume) : asked(false, 'needResume')],
    ['message', messageError(a.message)],
    ['skills', student ? skillsError(a.skills) : undefined],
    ['availability', asked(within(a.availability, AVAILABILITY), 'availability')],
    ['unpaid', unpaid && !a.unpaid ? 'unpaid' : undefined],
    ['consent', a.consent ? undefined : 'consent'],
  ];
  return Object.fromEntries(found.filter(([, code]) => code));
}

/** The first problem in the order of the form, for a browser without JavaScript. */
export const firstCode = (e: Errors): Code => {
  const f = FIELDS.find((x) => e[x]);
  return (f && e[f]) ?? 'generic';
};
