import { expect, test, type Page } from '@playwright/test';
import { contactEmail, mailtoHref } from '../../src/lib/emails';

// Phase 2: keyboard and behaviour for every §7 component (§16.1, §20.3).
const KS = '/dev/kitchen-sink';
const desktopOnly = () =>
  test.skip(!test.info().project.name.endsWith('desktop'), 'desktop layout');
const mobileOnly = () => test.skip(!test.info().project.name.endsWith('mobile'), 'mobile layout');
const scrollTo = (page: Page, y: number) => page.evaluate((v) => window.scrollTo(0, v), y);

test.describe('nav (§7.2)', () => {
  test('lockup, landmark and scroll states', async ({ page }) => {
    desktopOnly();
    await page.goto(KS);
    await expect(page.getByRole('link', { name: 'AERION, home' })).toHaveAttribute('href', '/');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    const nav = page.locator('[data-nav]');
    await expect(nav).not.toHaveClass(/scrolled/);
    await scrollTo(page, 200);
    await expect(nav).toHaveClass(/scrolled/);
    await scrollTo(page, 1400);
    await expect(nav).toHaveClass(/hide/);
    await scrollTo(page, 1300);
    await expect(nav).not.toHaveClass(/hide/);
  });

  test('five links keep clear of the logo and the button at every desktop width', async ({
    page,
  }) => {
    desktopOnly();
    await page.goto('/careers');
    for (const width of [901, 960, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 700 });
      const gap = await page.evaluate(() => {
        // a missing element gives NaN, which no comparison passes
        const box = (e?: Element | null) => e?.getBoundingClientRect() ?? new DOMRect(NaN);
        const links = [...document.querySelectorAll('.nav-c .nav-l')];
        return {
          links: box(links[1]).left - box(links[0]).right,
          logo: box(links[0]).left - box(document.querySelector('.lockup-word')).right,
          button: box(document.querySelector('.nav-r .btn')).left - box(links.at(-1)).right,
        };
      });
      expect(gap.button, `button at ${width}`).toBeGreaterThanOrEqual(gap.links);
      expect(gap.logo, `logo at ${width}`).toBeGreaterThanOrEqual(gap.links);
    }
  });

  test('mega panel by keyboard: ArrowDown opens, arrows move, Esc returns focus', async ({
    page,
  }) => {
    desktopOnly();
    await page.goto(KS);
    const trigger = page.locator('[data-mega-trigger]');
    const panel = page.locator('#mega');
    await expect(panel).toBeHidden();
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeVisible();
    await expect(page.locator('.mega-link').first()).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.mega-link').nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.locator('.mega-link').last()).toHaveAttribute('href', '/whatsapp-automation');
    await expect(page.locator('.mega-link').last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
    await expect(panel).toBeHidden();
  });

  test('mega panel: click toggles, focus leaving closes it', async ({ page }) => {
    desktopOnly();
    await page.goto(KS);
    const trigger = page.locator('[data-mega-trigger]');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.mega-link')).toHaveCount(5);
    await page.locator('.mega-link').last().focus();
    await page.keyboard.press('Tab');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

test('sections without a heading of their own are named for screen readers', async ({ page }) => {
  for (const [path, name] of [
    ['/about', 'Principles'],
    ['/contact', contactEmail ? 'Two ways to reach us' : 'Send us a message'],
    ['/contact', 'Contact details'],
    ['/free-audit', 'How the audit works'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }
});

test.describe('mobile menu (§7.3)', () => {
  test('opens, traps focus, Esc closes and returns focus', async ({ page }) => {
    mobileOnly();
    await page.goto(KS);
    const btn = page.locator('[data-menu-trigger]');
    const menu = page.locator('#menu');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toBeVisible();
    await expect(page.locator('.mm-link').first()).toBeFocused();
    expect(await page.locator('main').evaluate((m) => (m as HTMLElement).inert)).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.classList.contains('menu-open')),
    ).toBe(true);
    // Tab 30 times: focus never leaves the nav bar + menu
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(
        () =>
          !!document.activeElement?.closest('#menu') ||
          !!document.activeElement?.closest('[data-nav]'),
      );
      expect(inside).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(btn).toBeFocused();
    await expect(menu).toBeHidden();
    expect(await page.locator('main').evaluate((m) => (m as HTMLElement).inert)).toBe(false);
  });

  test('has every §7.3 link and the contact routes', async ({ page }) => {
    mobileOnly();
    await page.goto(KS);
    await page.locator('[data-menu-trigger]').click();
    await expect(page.locator('.mm-link')).toHaveText([
      'Clinics',
      'Coaching institutes',
      'WhatsApp automation',
      'Work',
      'Free audit',
      'About',
      'Careers',
      'Contact',
    ]);
    // Release 2 §5.1: "Email us" and the contact form once the business email is set, until
    // then the contact form alone; never WhatsApp, Call or hours (FA §4)
    const routes = page.locator('.mm-routes a');
    if (contactEmail) {
      await expect(routes).toHaveCount(2);
      await expect(routes.first()).toHaveAttribute('href', mailtoHref(contactEmail));
      await expect(routes.first()).toHaveText('Email us');
      await expect(routes.nth(1)).toHaveAttribute('href', '/contact');
      await expect(routes.nth(1)).toContainText('Contact form');
    } else {
      await expect(routes).toHaveCount(1);
      await expect(routes.first()).toHaveAttribute('href', '/contact');
      await expect(routes.first()).toHaveText('Contact form');
    }
  });
});

test.describe('mobile action bar (§7.4)', () => {
  test('appears after the hero, hides while a field has focus', async ({ page }) => {
    mobileOnly();
    await page.goto(KS);
    const bar = page.locator('[data-mbar]');
    await expect(bar).not.toHaveClass(/show/);
    await scrollTo(page, 1500);
    await expect(bar).toHaveClass(/show/);
    await page.locator('#f-biz').focus();
    await expect(bar).toBeHidden();
  });

  test('desktop never shows it', async ({ page }) => {
    desktopOnly();
    await page.goto(KS);
    await expect(page.locator('[data-mbar]')).toBeHidden();
  });
});

test.describe('footer (§7.22)', () => {
  test('columns, placeholders and back to top', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('html')).toHaveClass(/motion-ready/);
    const footer = page.locator('footer');
    await expect(footer.locator('.ftl .eb')).toHaveText([
      'Solutions',
      'Company',
      'Legal',
      'Contact',
    ]);
    await expect(footer).toContainText(
      'AERION is a founder-run business operated by Pranav Magar and Raj. Not yet incorporated.',
    );
    await expect(footer).toContainText(`© ${new Date().getFullYear()} AERION`);
    await expect(footer.locator('[data-signoff]')).toHaveText("Building what's next.");
    // Release 2 §5.1: the business email only once it is set, the contact form always
    await expect(footer.locator('a[href^="mailto:"]')).toHaveCount(contactEmail ? 1 : 0);
    if (contactEmail)
      await expect(footer.locator(`a[href="${mailtoHref(contactEmail)}"]`)).toHaveText(
        contactEmail,
      );
    await expect(footer.locator('a[href="/contact"]').first()).toBeAttached();
    await expect(footer).not.toContainText(/Mon–Sat|WhatsApp us|\+91/);
    await expect(footer).not.toContainText(/Pvt|LLP/);
    await footer.locator('[data-top]').scrollIntoViewIfNeeded();
    await footer.locator('[data-top]').click();
    await expect(page.locator('main#main')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
  });
});

test.describe('segmented control (§7.8)', () => {
  test('click and arrow keys move the pill with a roving tabindex', async ({ page }) => {
    await page.goto(KS);
    const seg = page.locator('#seg-type');
    const btns = seg.locator('button');
    await btns.nth(2).click();
    await expect(btns.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(btns.nth(0)).toHaveAttribute('aria-pressed', 'false');
    expect(await seg.evaluate((el) => el.style.getPropertyValue('--i'))).toBe('2');
    await expect(page.locator('#seg-out')).toHaveText('seg:change → Other (2)');
    await btns.nth(2).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(btns.nth(1)).toBeFocused();
    await expect(btns.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Home');
    await expect(btns.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('End');
    await expect(btns.nth(2)).toHaveAttribute('aria-pressed', 'true');
    expect(await btns.evaluateAll((bs) => bs.map((b) => (b as HTMLElement).tabIndex))).toEqual([
      -1, -1, 0,
    ]);
  });

  test('language options carry lang attributes (§4.4)', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('#seg-lang button[lang="mr"]')).toHaveText('मराठी');
    await expect(page.locator('#seg-lang button[lang="hi"]')).toHaveText('हिंदी');
  });
});

test.describe('vertical tabs (§7.9)', () => {
  test('arrow keys, Home and End switch panels', async ({ page }) => {
    await page.goto(KS);
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(4);
    await expect(page.locator('#who-panel-0')).toBeVisible();
    await tabs.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#who-panel-1')).toBeVisible();
    await expect(page.locator('#who-panel-0')).toBeHidden();
    await page.keyboard.press('End');
    await expect(page.locator('#who-panel-3')).toBeVisible();
    await page.keyboard.press('Home');
    await expect(page.locator('#who-panel-0')).toBeVisible();
  });

  test('without JS the first panel shows', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(KS);
    await expect(page.locator('#who-panel-0')).toBeVisible();
    await expect(page.locator('#who-panel-1')).toBeHidden();
    await ctx.close();
  });
});

test.describe('accordion (§7.10)', () => {
  test('first open; one open at a time; Enter and Space', async ({ page }) => {
    await page.goto(KS);
    const qs = page.locator('#controls .faq-q');
    await expect(qs.nth(0)).toHaveAttribute('aria-expanded', 'true');
    await expect(qs.nth(1)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#faq-a-1')).not.toHaveClass(/open/);
    await qs.nth(1).click();
    await expect(qs.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await expect(qs.nth(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#faq-a-1 .faq-a')).toBeVisible();
    await qs.nth(2).focus();
    await page.keyboard.press('Enter');
    await expect(qs.nth(2)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press(' ');
    await expect(qs.nth(2)).toHaveAttribute('aria-expanded', 'false');
  });

  test('without JS every answer is visible', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(KS);
    for (let i = 0; i < 4; i++) await expect(page.locator(`#faq-a-${i} .faq-a`)).toBeVisible();
    await ctx.close();
  });
});

test.describe('form controls (§7.11)', () => {
  test('validates on submit and blur, never while typing', async ({ page }) => {
    await page.goto(KS);
    const form = page.locator('form[data-validate]');
    await form.getByRole('button', { name: /Get my free audit/ }).click();
    const biz = page.locator('#f-biz');
    await expect(biz).toBeFocused();
    await expect(biz).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#f-biz-err')).toContainText('Please fill this in.');
    await expect(page.locator('#f-consent')).toHaveAttribute('aria-invalid', 'true');

    const em = page.locator('#f-email');
    await em.fill('12345');
    await expect(page.locator('#f-email-err')).toContainText('Please fill this in.'); // unchanged while typing
    await em.blur();
    await expect(page.locator('#f-email-err')).toContainText(
      'Enter an email address, like name@example.com.',
    );
    await em.fill('owner@example.com');
    await em.blur();
    await expect(page.locator('#f-email-err')).toBeHidden();
    await expect(em).not.toHaveAttribute('aria-invalid', 'true');
    await expect(em).toHaveAttribute('inputmode', 'email');
    await expect(em).toHaveAttribute('autocomplete', 'email');
  });

  test('a valid form submits', async ({ page }) => {
    await page.goto(KS);
    await page.locator('#f-biz').fill('Smile Dental');
    await page.locator('#f-email').fill('owner@example.com');
    await page.locator('#f-consent').check();
    await page.locator('form[data-validate] button[type=submit]').click();
    await expect(page.locator('#toasts')).toContainText('Form is valid');
  });

  test('consent starts unticked; label wraps the whole row', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('#f-consent')).not.toBeChecked();
    await page.getByText('I agree to be contacted about my audit.').click();
    await expect(page.locator('#f-consent')).toBeChecked();
  });

  test('toggle is a switch; stepper respects bounds; radio cards use arrows', async ({ page }) => {
    await page.goto(KS);
    const sw = page.getByRole('switch', { name: 'Hosting for a year' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.focus();
    await page.keyboard.press('Space');
    await expect(sw).toHaveAttribute('aria-checked', 'true');

    const more = page.getByRole('button', { name: 'More extra pages' });
    const fewer = page.getByRole('button', { name: 'Fewer extra pages' });
    await fewer.click();
    await fewer.click();
    await expect(page.locator('output#pages')).toHaveText('0');
    await expect(fewer).toBeDisabled();
    for (let i = 0; i < 12; i++) if (await more.isEnabled()) await more.click();
    await expect(page.locator('output#pages')).toHaveText('10');
    await expect(more).toBeDisabled();

    const radios = page.locator('input[name=care]');
    await radios.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(radios.nth(1)).toBeChecked();
  });
});

test.describe('toast and consent (§7.20, §7.21)', () => {
  test('toast appears with role=status and leaves after 4s', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('#toasts')).toHaveAttribute('role', 'status');
    await page.locator('#toast-demo').click();
    await expect(page.locator('.toast')).toHaveText('Email copied');
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 6000 });
  });

  test('consent bar is hidden by default', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('[data-consent]')).toBeHidden();
  });
});

test.describe('mocks, marquee, counter (§7.12–§7.15)', () => {
  test('phone chat is a polite log; listing is labelled illustrative', async ({ page }) => {
    await page.goto(KS);
    const log = page.getByRole('log', { name: 'Demo conversation', exact: true });
    await expect(log).toHaveAttribute('aria-live', 'polite');
    await expect(
      page.getByRole('img', {
        name: 'Illustrative listing: Smile Dental, 4.8 stars from 126 reviews',
      }),
    ).toBeVisible();
    await expect(page.locator('[data-report] .rm-mark')).toHaveAttribute('data-word', 'SAMPLE');
    await expect(page.locator('[data-report]')).toContainText('Audit report · sample');
    await expect(page.locator('[data-report] .rm-row dd')).toHaveText([
      'NEEDS WORK',
      'FAIR',
      'GOOD',
    ]);
  });

  test('marquee: duplicate hidden from AT; reduced motion removes it and stops', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(KS);
    await expect(page.locator('.mq .dup')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.mq .dup')).toBeHidden();
    expect(await page.locator('.mq').evaluate((el) => getComputedStyle(el).animationName)).toBe(
      'none',
    );
    await ctx.close();
  });

  test('marquee pauses off-screen', async ({ page }) => {
    await page.goto(KS);
    await expect(page.locator('[data-marquee]')).toHaveClass(/idle/);
    await page.locator('[data-marquee]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-marquee]')).not.toHaveClass(/idle/);
  });

  test('counter renders its final value without JS', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(KS);
    await expect(page.locator('[data-counter]')).toHaveText('41%');
    await ctx.close();
  });
});

test('kitchen sink has no horizontal scroll at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(KS);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
