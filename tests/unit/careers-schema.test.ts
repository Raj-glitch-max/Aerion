import { test, expect } from '@playwright/test';
import careers from '../../content/careers.json' with { type: 'json' };
import {
  OPEN_SLUG,
  RESUME_MAX,
  count,
  email,
  firstCode,
  line,
  link,
  phone,
  text,
  validate,
  type Application,
  type Errors,
  type Resume,
} from '../../src/lib/careers-schema';

// Release 2 §7.3: the rules the application form and the Worker share.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'pure logic: run once');
});

const bytes = (s: string) => new TextEncoder().encode(s);
const PDF: Resume = { size: 120_000, type: 'application/pdf', head: bytes('%PDF-1.7') };
const GOOD: Application = {
  role: 'frontend-developer',
  name: 'Asha Rao',
  email: 'asha@example.com',
  area: '',
  link: 'https://github.com/asha',
  message: 'x'.repeat(40),
  consent: true,
  resume: PDF,
};
const LISTS = { areas: careers.openApplication.areas, roles: ['frontend-developer'] };
const errors = (over: Partial<Application>): Errors => validate({ ...GOOD, ...over }, LISTS);

const CASES: [string, Partial<Application>, Errors][] = [
  ['everything valid', {}, {}],
  ['a name of 1 character', { name: 'A' }, { name: 'name' }],
  ['a name of 101 characters', { name: 'a'.repeat(101) }, { name: 'name' }],
  ['a name of 100 characters', { name: 'a'.repeat(100) }, {}],
  ['a name of spaces', { name: '     ' }, { name: 'name' }],
  ['email a@b', { email: 'a@b' }, { email: 'email' }],
  ['an email the relay would refuse', { email: 'name@example.c' }, { email: 'email' }],
  ['an email over 254 characters', { email: `${'x'.repeat(250)}@a.io` }, { email: 'email' }],
  ['an http link', { link: 'http://x.com' }, { link: 'link' }],
  ['a link without a dot in the host', { link: 'https://nodot' }, { link: 'link' }],
  ['a link without https', { link: 'github.com/asha' }, { link: 'link' }],
  ['a script link', { link: 'javascript:alert(1)' }, { link: 'link' }],
  ['a link over 300 characters', { link: `https://x.com/${'a'.repeat(300)}` }, { link: 'link' }],
  ['no resume and no link', { link: '', resume: null }, { link: 'needResumeOrLink' }],
  ['a link only', { resume: null }, {}],
  ['a resume only', { link: '' }, {}],
  ['a PNG', { resume: { ...PDF, type: 'image/png' } }, { resume: 'resumeType' }],
  ['a PNG named .pdf', { resume: { ...PDF, head: bytes('\u0089PNG') } }, { resume: 'resumeType' }],
  ['an empty file', { resume: { ...PDF, size: 0, head: bytes('') } }, { resume: 'resumeType' }],
  ['a PDF without a type', { resume: { ...PDF, type: '' } }, {}],
  ['2,097,153 bytes', { resume: { ...PDF, size: RESUME_MAX + 1 } }, { resume: 'resumeSize' }],
  ['2,097,152 bytes', { resume: { ...PDF, size: 2_097_152 } }, {}],
  ['39 characters', { message: 'x'.repeat(39) }, { message: 'messageShort' }],
  ['39 and spaces', { message: ` ${'x'.repeat(39)}  ` }, { message: 'messageShort' }],
  ['1,500 characters', { message: 'x'.repeat(1500) }, {}],
  ['1,501 characters', { message: 'x'.repeat(1501) }, { message: 'messageLong' }],
  ['no consent', { consent: false }, { consent: 'consent' }],
  ['a role that is not published', { role: 'astronaut' }, { role: 'generic' }],
  ['an open application with no area', { role: OPEN_SLUG }, { area: 'area' }],
  ['an open application with a made-up area', { role: OPEN_SLUG, area: 'X' }, { area: 'area' }],
  ['an open application', { role: OPEN_SLUG, area: 'Engineering' }, {}],
];
for (const [what, over, expected] of CASES)
  test(`${what}: ${JSON.stringify(expected)}`, () => {
    expect(errors(over)).toEqual(expected);
  });

const INTERN: Partial<Application> = {
  link: '',
  phone: '+91 98765 43210',
  city: 'Nagpur, Goa',
  college: 'City College',
  course: 'BCom',
  year: 'Second year',
  skills: 'x'.repeat(10),
  availability: 'From January',
  unpaid: true,
};
const INTERN_CASES: [string, Partial<Application>, Errors][] = [
  ['everything valid', {}, {}],
  ['a phone number without its country code', { phone: '(98765) 432-10' }, {}],
  ['a phone number of 9 digits', { phone: '987654321' }, { phone: 'phone' }],
  ['a phone number of 16 digits', { phone: '9'.repeat(16) }, { phone: 'phone' }],
  ['words for a phone number', { phone: 'call me maybe' }, { phone: 'phone' }],
  ['no city', { city: ' ' }, { city: 'city' }],
  ['a college of 121 characters', { college: 'x'.repeat(121) }, { college: 'college' }],
  ['no course', { course: '' }, { course: 'course' }],
  ['no year', { year: '' }, { year: 'year' }],
  ['a made-up year', { year: 'Ninth year' }, { year: 'year' }],
  ['an http portfolio', { portfolio: 'http://x.com' }, { portfolio: 'link' }],
  ['a link and no resume', { link: 'https://x.com', resume: null }, { resume: 'needResume' }],
  ['9 characters of skills', { skills: 'x'.repeat(9) }, { skills: 'skillsShort' }],
  ['1,001 characters of skills', { skills: 'x'.repeat(1001) }, { skills: 'skillsLong' }],
  ['no availability', { availability: '' }, { availability: 'availability' }],
  ['the unpaid box left empty', { unpaid: false }, { unpaid: 'unpaid' }],
];
const INTERN_LISTS = { ...LISTS, years: careers.form.years, asks: ['student', 'unpaid'] as const };
for (const [what, over, expected] of INTERN_CASES)
  test(`an internship, ${what}: ${JSON.stringify(expected)}`, () => {
    expect(validate({ ...GOOD, ...INTERN, ...over }, INTERN_LISTS)).toEqual(expected);
  });

test('a paid internship has no unpaid box; an open application asks for no studies', () => {
  const paid = { ...INTERN_LISTS, asks: ['student'] as const };
  expect(validate({ ...GOOD, ...INTERN, unpaid: false }, paid)).toEqual({});
  const open = { ...GOOD, role: OPEN_SLUG, area: 'Engineering' };
  expect(validate(open, INTERN_LISTS)).toEqual({});
});

test('several problems come back together, and the first one in form order leads', () => {
  const e = errors({ message: '', email: 'x', consent: false });
  expect(e).toEqual({ email: 'email', message: 'messageShort', consent: 'consent' });
  expect(firstCode(e)).toBe('email');
  expect(firstCode({})).toBe('generic');
});

test('the form leaves out the list of roles, because its page fixes the role', () => {
  expect(validate({ ...GOOD, role: 'anything' }, { areas: LISTS.areas })).toEqual({});
});

test('values are cleaned the same way everywhere', () => {
  expect(line('  Asha\r\n  Rao\t')).toBe('Asha Rao');
  expect(email(' Asha@Example.COM ')).toBe('asha@example.com');
  // a pasted link cannot carry a line break into the mail
  expect(link(' https://x.com/a\nb ')).not.toMatch(/\s/);
  expect(phone(' +91 (98765) 432-10 ')).toBe('+919876543210');
  expect(text('one\r\ntwo\u0000')).toBe('one\ntwo');
  // Postgres counts characters, not UTF-16 units
  expect(count('👋🏽 नमस्ते')).toBe([...'👋🏽 नमस्ते'].length);
});

test('every code the form can show has its text, and area falls back to the general one', () => {
  const codes = [...CASES, ...INTERN_CASES]
    .flatMap(([, , e]) => Object.values(e))
    .filter((c) => c !== 'area');
  for (const c of new Set([...codes, 'rate', 'generic']))
    expect(careers.form.errors, c).toHaveProperty(c);
});
