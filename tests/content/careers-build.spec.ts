import { existsSync, readdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import careers from '../../content/careers.json' with { type: 'json' };
import { careersEmail } from '../../src/lib/emails';
import { abs } from '../../src/lib/site';
import { ROLES } from '../../worker/src/roles.generated';
import { builtFiles, builtPages, DIST, pageText, readBuilt, routeOf } from './built';
import { expectRolePage, jobPostings } from './roles';

// Release 2 §3, §7.4: the careers pages of the build that ships. The role pages are read from the
// build itself, so publishing a role changes nothing here.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'static output: run once');
});

const { empty } = careers.roles;
const OPEN = `/careers/${careers.openApplication.slug}`;
const files = (dir: string) =>
  readdirSync(dir)
    .filter((f) => /^[^_].*\.md$/.test(f))
    .map((f) => f.slice(0, -3));
const published = builtPages()
  .map(routeOf)
  .filter((r) => r.startsWith('/careers/') && r !== OPEN && r !== '/careers/applied')
  .map((r) => r.slice('/careers/'.length))
  .sort();

test('no draft is anywhere in the build', () => {
  const live = files('content/careers/roles');
  const drafts = files('content/careers/roles/_drafts').filter((f) => !live.includes(f));
  expect(published.filter((r) => !live.includes(r))).toEqual([]);
  const found = drafts.flatMap((slug) =>
    builtFiles().filter((f) => f.includes(slug) || readBuilt(f).includes(slug)),
  );
  expect(found).toEqual([]);
});

// a bare `wrangler deploy` follows this file, and after a preview build that publishes the drafts
test('no build leaves deploy settings of its own', () => {
  expect(existsSync('.wrangler/deploy/config.json')).toBe(false);
});

test('/careers lists the published roles, or shows its empty state', async ({ page }) => {
  const html = readBuilt(`${DIST}/careers.html`);
  await page.setContent(html.replace(/<script[\s\S]*?<\/script>/g, ''));
  const links = page.locator('[data-role-list] a');
  await expect(links).toHaveCount(published.length);
  const hrefs = await links.evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  expect(hrefs.sort()).toEqual(published.map((r) => `/careers/${r}`));
  const state = page.locator('#roles [data-role-empty]');
  await expect(state).toHaveCount(published.length ? 0 : 1);
  if (published.length) return;
  await expect(state).toContainText(empty.title);
  await expect(state).toContainText(empty.body);
  await expect(state.getByRole('link', { name: empty.cta })).toHaveAttribute('href', OPEN);
});

test('each role page is complete, and no other page claims a job', () => {
  for (const f of builtPages()) {
    const slug = routeOf(f).slice('/careers/'.length);
    if (published.includes(slug)) expectRolePage(readBuilt(f), slug);
    else expect(jobPostings(readBuilt(f)), routeOf(f)).toEqual([]);
  }
});

test('the Worker takes applications for exactly the published roles, with the rules of their forms', () => {
  expect(Object.keys(ROLES).sort()).toEqual(published);
  for (const [slug, { asks }] of Object.entries(ROLES)) {
    const html = readBuilt(`${DIST}/careers/${slug}.html`);
    const [job] = jobPostings(html);
    expect(asks.includes('student'), slug).toBe(job?.['employmentType'] === 'INTERN');
    const pay = /data-pay[^>]*>([^<]+)/.exec(html)?.[1]?.trim() ?? '';
    expect(asks.includes('unpaid'), slug).toBe(/^Unpaid/.test(pay));
  }
});

test('sitemap and llms.txt name the careers pages, never the confirmation', () => {
  const sitemap = readBuilt(`${DIST}/sitemap-0.xml`);
  const here = ['/careers', OPEN, ...published.map((r) => `/careers/${r}`)];
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? '');
  expect(listed.filter((l) => l.includes('/careers')).sort()).toEqual(here.map(abs).sort());
  const llms = readBuilt(`${DIST}/llms.txt`);
  const section = /## Careers\n([\s\S]*?)\n\n/.exec(llms)?.[1] ?? '';
  for (const s of [`(${abs('/careers')})`, `(${abs(OPEN)})`, careersEmail])
    expect(section).toContain(s);
  const applied = readBuilt(`${DIST}/careers/applied.html`);
  expect(applied).toContain('<meta name="robots" content="noindex, nofollow"');
});

test('the privacy page says what happens to an application', async ({ page }) => {
  const { body } = await pageText(page, `${DIST}/privacy.html`);
  const text = body.replace(/\s+/g, ' ');
  expect(text).toContain('From job applicants');
  expect(text).toContain(`We keep applications for up to ${careers.data.retentionMonths} months`);
  expect(text).toContain('This includes applications and uploaded resumes.');
});
