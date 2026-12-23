import { test, expect } from '@playwright/test';
import careers from '../../content/careers.json' with { type: 'json' };
import { expectRolePage } from '../content/roles';
import { expectNoViolations, INTERN, OPEN, roles } from './roles';

// Release 2 §7.4: the role list and every role page, in the build that includes the drafts.
const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const labels = careers.role.factLabels;
const ALL = ['/careers', OPEN, '/careers/applied', ...roles.map((r) => `/careers/${r.slug}`)];

test('/careers lists every role, newest first, and has no empty state', async ({ page }) => {
  await page.goto('/careers');
  const rows = page.locator('#roles [data-role-list] a');
  await expect(rows).toHaveCount(roles.length);
  await expect(page.locator('[data-role-empty]')).toHaveCount(0);
  const dates: string[] = [];
  for (const row of await rows.all()) {
    const href = await row.getAttribute('href');
    const role = roles.find((r) => href === `/careers/${r.slug}`);
    expect(role, String(href)).toBeDefined();
    const f = role?.front ?? {};
    await expect(row.locator('h3')).toHaveText(f['title'] ?? '');
    await expect(row).toContainText(f['summary'] ?? '');
    const facts = ['team', 'type', 'location', 'duration'].flatMap((k) => f[k] ?? []);
    // an amount is only on the role's own page
    if (/^Unpaid/.test(f['compensation'] ?? '')) facts.push(f['compensation'] ?? '');
    const shown = await row.locator('.car-row-m > span').allTextContents();
    expect(shown.map(norm)).toEqual([careers.roles.status, ...facts]);
    await expect(row).toContainText(careers.roles.viewLabel);
    dates.push(f['posted'] ?? '');
  }
  expect(dates).toEqual([...dates].sort().reverse());
});

for (const { slug, front } of roles) {
  test(`${slug}: heading, facts that exist, body and structured data`, async ({
    page,
    request,
  }) => {
    expectRolePage(await (await request.get(`/careers/${slug}`)).text(), slug);
    await page.goto(`/careers/${slug}`);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(front['title'] ?? '');
    const posted = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });
    const facts = [
      [labels.team, front['team']],
      [labels.type, front['type']],
      [labels.location, front['location']],
      ...(['duration', 'openings', 'experience'] as const).flatMap((k) =>
        front[k] ? [[labels[k], front[k]]] : [],
      ),
      [labels.posted, posted.format(new Date(front['posted'] ?? ''))],
      // these only when the role file has them
      ...(front['reportsTo'] ? [[labels.reportsTo, front['reportsTo']]] : []),
      ...(front['compensation'] ? [[labels.compensation, front['compensation']]] : []),
    ];
    for (const list of ['.car-facts', '.car-card dl'])
      expect(
        await page
          .locator(`${list} > div`)
          .evaluateAll((d) => d.map((x) => [...x.children].map((c) => c.textContent?.trim()))),
      ).toEqual(facts);
    await expect(page.locator('.car-page-head .lead')).toHaveText(front['summary'] ?? '');
    expect(await page.locator('.car-text h2').count()).toBeGreaterThan(1);
    await expect(page.locator('.car-card a')).toHaveAttribute('href', '#apply');
    await expect(page.locator('a[href="/careers"]', { hasText: careers.role.back })).toHaveCount(2);
  });
}

test('the title of a role moves between the list and its page', async ({ page, isMobile }) => {
  // Chrome drops most cross-page transitions when it emulates a phone, on /work as well
  test.skip(!!isMobile, 'not in phone emulation');
  await page.addInitScript(() => {
    addEventListener('pagereveal', (e) => {
      const vt = (e as Event & { viewTransition?: { ready: Promise<void> } | null }).viewTransition;
      void vt?.ready.then(() => {
        const moved = [...document.querySelectorAll<HTMLElement>('[data-vt-frame]')].find(
          (x) => x.style.viewTransitionName === 'shared',
        );
        document.documentElement.dataset['moved'] = moved?.dataset['vtFrame'] ?? '';
      });
    });
  });
  // a busy browser may change the page without a transition, so the visit is made again then
  await expect(async () => {
    await page.goto('/careers');
    const row = page.locator('[data-role-list] a').first();
    await row.scrollIntoViewIfNeeded();
    const href = await row.getAttribute('href');
    await row.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator('html')).toHaveAttribute(
      'data-moved',
      `role:${href?.split('/').pop()}`,
      { timeout: 1500 },
    );
  }).toPass({ timeout: 25_000 });
});

test('on phones the bar offers only the application, and leaves when the form is there', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, '≤900px only');
  for (const path of [INTERN, OPEN]) {
    await page.goto(path);
    const bar = page.locator('[data-mbar]');
    const link = bar.getByRole('link');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveText(careers.form.title);
    await expect(link).toHaveAttribute('href', '#apply');
    // the open application has the form right under its heading, so the bar has nothing to offer
    if (path === OPEN) continue;
    await page.locator('.car-text').scrollIntoViewIfNeeded();
    await expect(bar).toHaveClass(/show/);
    await link.click();
    await expect(page.locator('#apply-h')).toBeInViewport();
    await expect(bar).not.toHaveClass(/show/);
  }
  await page.goto('/careers/applied');
  await expect(page.locator('[data-mbar]')).toHaveCount(0);
});

test('no page scrolls sideways, from 360 to 1280 px', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'one browser is enough');
  for (const width of [360, 375, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ALL) {
      await page.goto(path);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

for (const path of ['/careers', INTERN, OPEN, '/careers/applied'])
  test(`axe: ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    await expectNoViolations(page, path);
  });
