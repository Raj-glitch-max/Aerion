import { test, expect } from '@playwright/test';
import careers from '../../content/careers.json' with { type: 'json' };
import { isOpen, roleAsks, roleDescription, roleFacts, type RoleData } from '../../src/lib/careers';

// Release 2 §3.2, §3.3: a role's closing day, its facts and its description.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'pure logic: run once');
});

const role: RoleData = {
  title: 'Studio Assistant',
  team: 'Operations',
  type: 'Part-time',
  location: 'Remote, India',
  posted: new Date('2026-12-01'),
  summary: "Keep the studio's records tidy.",
};

test('a role is open through its closing day in India', () => {
  const closes = new Date('2026-12-22');
  expect(isOpen(undefined, new Date('2030-01-01'))).toBe(true);
  expect(isOpen(closes, new Date('2026-12-22T18:29:59Z'))).toBe(true);
  expect(isOpen(closes, new Date('2026-12-22T18:30:00Z'))).toBe(false);
});

test('compensation and reports-to appear only when the role has them; pay is marked', () => {
  const l = careers.role.factLabels;
  const always = [
    { label: l.team, value: 'Operations' },
    { label: l.type, value: 'Part-time' },
    { label: l.location, value: 'Remote, India' },
    { label: l.posted, value: '1 December 2026' },
  ];
  expect(roleFacts(role)).toEqual(always);
  expect(roleFacts({ ...role, reportsTo: 'Raj', compensation: '₹15,000 a month' })).toEqual([
    ...always,
    { label: l.reportsTo, value: 'Raj' },
    { label: l.compensation, value: '₹15,000 a month', pay: true },
  ]);
});

test('duration, openings and experience stand before the date', () => {
  const l = careers.role.factLabels;
  const more = { duration: '6 weeks', openings: '2', experience: 'Freshers' };
  expect(roleFacts({ ...role, ...more }).map((f) => f.label)).toEqual([
    l.team,
    l.type,
    l.location,
    l.duration,
    l.openings,
    l.experience,
    l.posted,
  ]);
});

test('the form asks for studies on an internship, and for the unpaid box only without pay', () => {
  const intern: RoleData = { ...role, type: 'Internship' };
  expect(roleAsks(role)).toEqual([]);
  expect(roleAsks(intern)).toEqual(['student']);
  expect(roleAsks({ ...intern, compensation: 'Fixed stipend' })).toEqual(['student']);
  expect(roleAsks({ ...intern, compensation: 'Unpaid academic internship' })).toEqual([
    'student',
    'unpaid',
  ]);
});

test('a description says what the role is and stays between 110 and 160 characters', () => {
  const short = roleDescription(role);
  expect(short).toMatch(/^Studio Assistant at AERION\. Keep the studio's records tidy\. /);
  const long = roleDescription({
    ...role,
    summary: 'Plan, write and check pages. '.repeat(7).trim(),
  });
  for (const d of [short, long]) {
    expect(d.length, d).toBeGreaterThanOrEqual(110);
    expect(d.length, d).toBeLessThanOrEqual(160);
  }
  expect(long).toMatch(/[a-z]…$/);
});
