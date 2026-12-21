import { test, expect, type Page } from '@playwright/test';
import home from '../../content/home.json' with { type: 'json' };

// Phase 5: signature interactions (§8.10–§8.14, §8.16, §8.17).
const ready = (page: Page) =>
  page.waitForFunction(() => document.documentElement.classList.contains('motion-ready'));

test.describe('bot demo (§8.14)', () => {
  for (const motion of ['reduce', 'no-preference'] as const) {
    test(`books a slot end to end (${motion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.goto('/');
      const demo = page.locator('#demo');
      const log = demo.getByRole('log');
      await demo.scrollIntoViewIfNeeded();
      const tap = async (name: string) => {
        await demo.getByRole('button', { name, exact: true }).click();
      };
      await tap('Book appointment');
      await expect(log).toContainText('Which doctor would you like to see?');
      // focus moves to the first new quick reply
      await expect(demo.getByRole('button', { name: 'Dr. Mehta' })).toBeFocused();
      await tap('Dr. Mehta');
      await expect(log).toContainText('Which day suits you?');
      await tap('Saturday');
      await expect(log).toContainText('Available slots:');
      await tap('11:30');
      await expect(log).toContainText('Saturday 11:30 with Dr. Mehta.');
      await expect(log).toContainText("We'll remind you a day before.");
      await expect(demo.locator('[data-bot-card]')).toBeVisible();
      await expect(demo.getByRole('button', { name: 'Start over' })).toBeVisible();
      const events = await page.evaluate(() => (window.__aerionEvents ?? []).map((e) => e.name));
      expect(events).toContain('bot_demo_start');
      expect(events).toContain('bot_demo_complete');
      await tap('Start over');
      await expect(log).toContainText(home.BOT.en.hi);
      await expect(log).not.toContainText('Which doctor');
    });
  }

  test('timings answers once and returns to the menu', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const demo = page.locator('#demo');
    await demo.getByRole('button', { name: 'Timings', exact: true }).click();
    await expect(demo.getByRole('log')).toContainText(home.BOT.en.answers[1] ?? '');
    await expect(demo.getByRole('button', { name: 'Book appointment' })).toBeVisible();
  });

  test('language switch re-renders the greeting with lang set', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const demo = page.locator('#demo');
    await demo.getByRole('button', { name: 'मराठी' }).click();
    await expect(demo.getByRole('log')).toContainText(home.BOT.mr.hi);
    await expect(demo.locator('.ps')).toHaveAttribute('lang', 'mr');
    await expect(demo.getByRole('button', { name: home.BOT.mr.menu[0] ?? '' })).toBeVisible();
    await demo.getByRole('button', { name: 'हिंदी' }).click();
    await expect(demo.getByRole('log')).toContainText(home.BOT.hi.hi);
  });
});

test.describe('pricing toggle (§12.10)', () => {
  test('swaps plan names and inclusions, keeps prices', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const sec = page.locator('#pricing');
    await sec.getByRole('button', { name: 'Coaching' }).click();
    await expect(sec.locator('[data-plan-name]').nth(1)).toHaveText(
      home.PLANS.coaching[1]?.[0] ?? '',
    );
    await expect(sec.locator('[data-plan-inc]').nth(1)).toHaveText(
      home.PLANS.coaching[1]?.[1] ?? '',
    );
    expect(await sec.locator('.h-plan .ctr').allTextContents()).toEqual([
      '₹9,999',
      '₹21,999',
      '₹37,999',
    ]);
    const ev = await page.evaluate(() =>
      window.__aerionEvents?.find((e) => e.name === 'pricing_toggle'),
    );
    expect(ev?.props).toEqual({ vertical: 'coaching' });
  });
});

test.describe('audit form submit (§8.13)', () => {
  const fillForm = async (page: Page) => {
    const f = page.locator('form[data-audit-form]');
    await f.getByLabel('Business name').fill('Smile Dental');
    await f.getByLabel('City').fill('Nashik');
    await f.locator('input[name="email"]').fill('owner@example.com');
    await f.getByRole('checkbox').check();
    return f;
  };

  for (const motion of ['reduce', 'no-preference'] as const) {
    test(`success shows the confirmation and moves focus (${motion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.route('**/api/audit', async (r) => {
        await new Promise((res) => setTimeout(res, 600));
        await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
      });
      await page.goto('/');
      const f = await fillForm(page);
      await f.getByRole('button', { name: /Get my free audit/ }).click();
      const done = page.locator('[data-form-done]');
      await expect(done).toBeVisible({ timeout: 5000 });
      await expect(done).toContainText("Got it. You'll hear from us by email within 24 hours.");
      await expect(done.locator('h3')).toBeFocused();
      await expect(f).toBeHidden();
      const ev = await page.evaluate(() =>
        window.__aerionEvents?.find((e) => e.name === 'audit_form_submit'),
      );
      expect(ev?.props).toEqual({ source_page: '/', type: 'Clinic' });
    });
  }

  test('failure morphs back, keeps values and shows the toast', async ({ page }) => {
    await page.route('**/api/audit', (r) => r.fulfill({ status: 500, body: 'no' }));
    await page.goto('/');
    const f = await fillForm(page);
    await f.getByRole('button', { name: /Get my free audit/ }).click();
    await expect(page.locator('.toast')).toContainText("Couldn't send. Please try again, or");
    await expect(page.locator('.toast a')).toHaveText('email us instead.');
    await expect(page.locator('.toast a')).toHaveAttribute(
      'href',
      'mailto:careers.aerion@gmail.com',
    );
    await expect(f.getByLabel('Business name')).toHaveValue('Smile Dental');
    await expect(f.getByRole('button', { name: /Get my free audit/ })).toBeVisible();
    await expect(page.locator('[data-form-done]')).toBeHidden();
  });

  test('reduced motion: the button reads "Sending…" while pending', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let release: () => void = () => undefined;
    await page.route('**/api/audit', async (r) => {
      await new Promise<void>((res) => (release = res));
      await r.fulfill({ status: 200, body: '{}' });
    });
    await page.goto('/');
    const f = await fillForm(page);
    await f.getByRole('button', { name: /Get my free audit/ }).click();
    await expect(f.locator('button[type=submit]')).toHaveText('Sending…');
    release();
    await expect(page.locator('[data-form-done]')).toBeVisible();
  });
});

test.describe('story (§8.10)', () => {
  test('desktop with motion: pins, steps follow scroll, Next/step rows jump', async ({
    page,
  }, info) => {
    test.skip(!info.project.name.endsWith('desktop'), 'desktop only');
    await page.goto('/');
    await ready(page);
    const story = page.locator('#story');
    await expect(story.locator('.story-steps')).toBeVisible();
    await expect(story.locator('.story-track-wrap')).toBeHidden();
    const top = await story.evaluate((el) => el.getBoundingClientRect().top + scrollY);
    await page.evaluate((y) => window.scrollTo(0, y + innerHeight * 0.8 * 2), top);
    await expect(story.locator('.story-step[aria-current="step"]')).toHaveAttribute(
      'data-step',
      '2',
      {
        timeout: 4000,
      },
    );
    // pinned: the section still sits at the top of the viewport
    expect(Math.abs(await story.evaluate((el) => el.getBoundingClientRect().top))).toBeLessThan(4);
    await expect(story.locator('[data-screen-wrap="2"]')).toBeVisible();
    await story.getByRole('button', { name: /Next moment/ }).click();
    await expect(story.locator('.story-step[aria-current="step"]')).toHaveAttribute(
      'data-step',
      '3',
      {
        timeout: 4000,
      },
    );
    await story.locator('.story-step[data-step="0"]').click();
    await expect(story.locator('.story-step[aria-current="step"]')).toHaveAttribute(
      'data-step',
      '0',
      {
        timeout: 4000,
      },
    );
  });

  test('mobile: snap track with a rail that follows scrollLeft', async ({ page }, info) => {
    test.skip(!info.project.name.endsWith('mobile'), 'mobile only');
    await page.goto('/');
    const track = page.locator('[data-story-track]');
    await track.scrollIntoViewIfNeeded();
    await track.evaluate((t) => t.scrollTo({ left: t.scrollWidth, behavior: 'instant' }));
    await expect
      .poll(() =>
        page.locator('.story-track-rail').evaluate((r) => r.style.getPropertyValue('--p')),
      )
      .toBe('1');
  });

  test('reduced motion: screens in their final state (typed query, all messages)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('.story-card [data-seq="query"]').first()).toHaveText(
      'dentist near me',
    );
    await expect(page.locator('.story-card').nth(3)).toContainText('Booked');
  });
});

test.describe('work track (§8.11)', () => {
  test('desktop with motion: pinned, vertical scroll moves the cards, rail fills', async ({
    page,
  }, info) => {
    test.skip(!info.project.name.endsWith('desktop'), 'desktop only');
    await page.goto('/');
    await ready(page);
    const sec = page.locator('#work');
    await expect(sec).toHaveClass(/is-pinned/);
    const top = await sec.evaluate((el) => el.getBoundingClientRect().top + scrollY);
    await page.evaluate((y) => window.scrollTo(0, y + 600), top);
    await expect
      .poll(() => page.locator('.h-track-in').evaluate((l) => getComputedStyle(l).transform))
      .not.toBe('none');
    await expect
      .poll(async () =>
        Number(
          await page
            .locator('#work [data-track-rail]')
            .evaluate((r) => r.style.getPropertyValue('--p')),
        ),
      )
      .toBeGreaterThan(0);
    await expect(sec.locator('.drag')).toHaveCount(1);
  });
});

test.describe('CTA pin drop (§8.16)', () => {
  test('motion: pin starts lifted and drops on entry', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const svg = page.locator('#audit .mq-night');
    await expect(svg).not.toHaveClass(/is-dropped/);
    await page.locator('#audit').scrollIntoViewIfNeeded();
    await expect(svg).toHaveClass(/is-dropped/);
  });

  test('reduced motion: pin drawn and building lit', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const top = page.locator('#audit .mqn-lit .mqn-top').first();
    await expect(top).toHaveCSS('fill', 'rgb(255, 178, 122)');
    await expect(page.locator('#audit .pin-drop')).toHaveCSS('opacity', '1');
  });
});

test.describe('kit bento (§8.17)', () => {
  test('motion: tiles end in their final state (stars, checks, spark)', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.locator('#kit .t-f').scrollIntoViewIfNeeded();
    await page.waitForTimeout(2200);
    await expect(page.locator('[data-kit-stars] .ic').last()).toHaveCSS(
      'color',
      'rgb(217, 64, 14)',
    );
    const off = await page
      .locator('[data-kit-checks] .ic path')
      .first()
      .evaluate((p) => getComputedStyle(p).strokeDashoffset);
    expect(off).toMatch(/^0(px)?$/);
    await expect(page.locator('#kit [data-counter="142"]')).toHaveText('142');
  });
});
