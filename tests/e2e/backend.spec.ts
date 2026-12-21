import { test, expect } from '@playwright/test';
import worker, { handleForm, handleEvent } from '../../worker/src/index';
import { validateAudit, validateContact, mapsUrl, mobile } from '../../worker/src/validate';
import { cleanEvent } from '../../worker/src/events';
import type { Env, Fetch } from '../../worker/src/env';

// Phase 11: the §17 Worker (pure handlers with injected fetch) and the site's form plumbing.
const desktopOnly = () => test.skip(test.info().project.name !== 'desktop', 'pure logic: run once');
const NOW = new Date('2026-12-21T10:00:00Z');
const AUDIT = {
  source: 'free-audit',
  source_page: '/free-audit',
  biz: 'Smile Dental',
  type: 'Clinic',
  city: 'Pune',
  maps: '',
  wa: '98765 43210',
  consent: 'on',
};

interface Call {
  url: string;
  init?: RequestInit;
}
function harness(over: Partial<Env> = {}, turnstileOk = true) {
  const calls: Call[] = [];
  const waits: Promise<unknown>[] = [];
  const fetch: Fetch = async (url, init) => {
    calls.push({ url, ...(init ? { init } : {}) });
    if (url.includes('turnstile')) return Response.json({ success: turnstileOk });
    return new Response(null, { status: 201 });
  };
  const env: Env = {
    SUPABASE_URL: 'https://db.example',
    SUPABASE_SERVICE_KEY: 'svc',
    TURNSTILE_SECRET: 'ts',
    RETENTION_DAYS: '90',
    RESEND_API_KEY: 're',
    NOTIFY_TO: 'to@example.com',
    NOTIFY_FROM: 'from@example.com',
    ...over,
  };
  const ctx = { waitUntil: (p: Promise<unknown>) => void waits.push(p) };
  return { calls, waits, fetch, env, ctx };
}
const post = (path: string, fields: Record<string, string>, json = true) =>
  new Request(`https://aerion.example${path}`, {
    method: 'POST',
    headers: json ? { Accept: 'application/json', 'CF-Connecting-IP': '1.2.3.4' } : {},
    body: new URLSearchParams(fields),
  });

test.describe('worker validation (§17.1, §17.2)', () => {
  test.beforeEach(desktopOnly);

  test('Indian mobile numbers normalise to E.164', () => {
    expect(mobile('98765 43210')).toBe('9876543210');
    expect(mobile('+91 98765-43210')).toBe('9876543210');
    expect(mobile('09876543210')).toBe('9876543210');
    expect(mobile('5876543210')).toBe('');
    expect(mobile('987654321')).toBe('');
  });

  test('maps links: only Google Maps hosts', () => {
    for (const ok of [
      'https://maps.app.goo.gl/abc',
      'https://goo.gl/maps/abc',
      'https://www.google.com/maps/place/x',
      'https://maps.google.com/?cid=1',
    ])
      expect(mapsUrl(ok), ok).toBe(true);
    for (const bad of [
      'https://evil.com/maps',
      'https://goo.gl/xyz',
      'javascript:alert(1)',
      'maps',
    ])
      expect(mapsUrl(bad), bad).toBe(false);
  });

  test('audit: cleaned row, then each failing field in order', () => {
    const v = validateAudit(AUDIT);
    expect(v).toEqual({
      ok: true,
      row: {
        biz: 'Smile Dental',
        type: 'Clinic',
        city: 'Pune',
        maps: null,
        wa: '+919876543210',
        consent: true,
        interest: null,
        source_page: '/free-audit',
        utm: null,
      },
    });
    const field = (f: Record<string, string>) => {
      const r = validateAudit({ ...AUDIT, ...f });
      return r.ok ? null : r.field;
    };
    expect(field({ biz: 'S' })).toBe('biz');
    expect(field({ biz: 'x'.repeat(121) })).toBe('biz');
    expect(field({ type: 'Bakery' })).toBe('type');
    expect(field({ city: '' })).toBe('city');
    expect(field({ maps: 'https://bing.com/maps' })).toBe('maps');
    expect(field({ wa: '12345' })).toBe('wa');
    expect(field({ consent: '' })).toBe('consent');
    const w = validateAudit({ ...AUDIT, interest: 'whatsapp', utm_source: 'ig' });
    expect(w.ok && w.row.interest).toBe('whatsapp');
    expect(w.ok && w.row.utm).toEqual({ utm_source: 'ig' });
  });

  test('contact: WhatsApp or email, message ≤ 1000', () => {
    const base = { name: 'Asha', contact: 'Asha@Example.com', msg: 'Hello', consent: 'on' };
    const e = validateContact(base);
    expect(e.ok && e.row.reach).toBe('asha@example.com');
    const m = validateContact({ ...base, contact: '9876543210', topic: 'whatsapp' });
    expect(m.ok && [m.row.reach, m.row.topic]).toEqual(['+919876543210', 'whatsapp']);
    const t = validateContact({ ...base, topic: 'nonsense' });
    expect(t.ok && t.row.topic).toBeNull();
    const bad = validateContact({ ...base, contact: 'nope' });
    expect(bad.ok ? null : bad.field).toBe('contact');
    const long = validateContact({ ...base, msg: 'x'.repeat(1001) });
    expect(long.ok ? null : long.field).toBe('msg');
  });

  test('events keep only listed props and drop numbers', () => {
    expect(cleanEvent({ name: 'nope', props: {} })).toBeNull();
    expect(
      cleanEvent({
        name: 'audit_form_submit',
        props: { source_page: '/', type: 'Clinic', wa: '9876543210' },
        path: '/',
      }),
    ).toEqual({
      name: 'audit_form_submit',
      props: { source_page: '/', type: 'Clinic' },
      path: '/',
    });
    expect(cleanEvent({ name: 'work_filter', props: { filter: '9876543210' } })?.props).toEqual({});
  });
});

test.describe('worker routes (§17)', () => {
  test.beforeEach(desktopOnly);

  test('audit success: verified, stored with retention, founders notified off the response', async () => {
    const h = harness();
    const res = await handleForm(
      post('/api/audit', { ...AUDIT, 'cf-turnstile-response': 'tok' }),
      h.env,
      h.ctx,
      h.fetch,
      NOW,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(h.calls[0]?.url).toContain('turnstile/v0/siteverify');
    const ins = h.calls[1];
    expect(ins?.url).toBe('https://db.example/rest/v1/audit_requests');
    const row = JSON.parse(String(ins?.init?.body));
    expect(row).toMatchObject({ wa: '+919876543210', status: 'new' });
    expect(row.delete_after).toBe('2027-03-21T10:00:00.000Z');
    expect(h.waits).toHaveLength(1);
    await Promise.all(h.waits);
    expect(h.calls[2]?.url).toBe('https://api.resend.com/emails');
  });

  test('400 names the field; failed Turnstile and missing token are refused', async () => {
    const h = harness();
    const r1 = await handleForm(
      post('/api/audit', { ...AUDIT, wa: '1' }),
      h.env,
      h.ctx,
      h.fetch,
      NOW,
    );
    expect(r1.status).toBe(400);
    expect(await r1.json()).toMatchObject({ field: 'wa' });
    const r2 = await handleForm(post('/api/audit', AUDIT), h.env, h.ctx, h.fetch, NOW);
    expect(r2.status).toBe(400);
    const h2 = harness({}, false);
    const r3 = await handleForm(
      post('/api/audit', { ...AUDIT, 'cf-turnstile-response': 'bad' }),
      h2.env,
      h2.ctx,
      h2.fetch,
      NOW,
    );
    expect(r3.status).toBe(400);
    expect(h.calls.filter((c) => c.url.includes('/rest/'))).toHaveLength(0);
  });

  test('honeypot: looks like success, stores nothing', async () => {
    const h = harness();
    const res = await handleForm(
      post('/api/audit', { ...AUDIT, company_site: 'spam.example' }),
      h.env,
      h.ctx,
      h.fetch,
      NOW,
    );
    expect(res.status).toBe(200);
    expect(h.calls).toHaveLength(0);
  });

  test('rate limit answers 429 before any work', async () => {
    const h = harness({ FORM_LIMITER: { limit: async () => ({ success: false }) } });
    const res = await handleForm(post('/api/contact', {}), h.env, h.ctx, h.fetch, NOW);
    expect(res.status).toBe(429);
    expect(h.calls).toHaveLength(0);
  });

  test('no-JS posts redirect back: sent, unverified, or the error anchor', async () => {
    const h = harness();
    const ok = await handleForm(post('/api/audit', AUDIT, false), h.env, h.ctx, h.fetch, NOW);
    expect(ok.status).toBe(303);
    expect(ok.headers.get('Location')).toBe('/free-audit?sent=1#audit-sent');
    expect(JSON.parse(String(h.calls[0]?.init?.body)).status).toBe('unverified');
    const home = await handleForm(
      post('/api/audit', { ...AUDIT, source: 'home', city: '' }, false),
      h.env,
      h.ctx,
      h.fetch,
      NOW,
    );
    expect(home.headers.get('Location')).toBe('/?error=city#audit-error');
    const c = await handleForm(
      post('/api/contact', { source: 'contact', name: 'A' }, false),
      h.env,
      h.ctx,
      h.fetch,
      NOW,
    );
    expect(c.headers.get('Location')).toBe('/contact?error=name#contact-error');
  });

  test('storage failure is a 500, never a false success', async () => {
    const h = harness({ SUPABASE_SERVICE_KEY: '' });
    const res = await handleForm(
      post('/api/audit', { ...AUDIT, 'cf-turnstile-response': 't' }),
      h.env,
      h.ctx,
      h.fetch,
      NOW,
    );
    expect(res.status).toBe(500);
  });

  test('/api/e stores clean events with a 204; other methods 405; assets pass through', async () => {
    const h = harness();
    const req = new Request('https://aerion.example/api/e', {
      method: 'POST',
      body: JSON.stringify({ name: 'faq_open', props: { page: '/', index: 2 }, path: '/' }),
    });
    const res = await handleEvent(req, h.env, h.fetch, NOW);
    expect(res.status).toBe(204);
    expect(h.calls[0]?.url).toBe('https://db.example/rest/v1/events');
    const junk = await handleEvent(
      new Request('https://aerion.example/api/e', { method: 'POST', body: '{' }),
      h.env,
      h.fetch,
      NOW,
    );
    expect(junk.status).toBe(204);
    const get = await worker.fetch(new Request('https://aerion.example/api/audit'), h.env, h.ctx);
    expect(get.status).toBe(405);
    const page = await worker.fetch(
      new Request('https://aerion.example/pricing'),
      {
        ASSETS: { fetch: async () => new Response('page') },
      },
      h.ctx,
    );
    expect(await page.text()).toBe('page');
  });
});

test.describe('site forms (§17.1)', () => {
  test('every form carries source_page, a honeypot out of reach, and no Turnstile until keyed', async ({
    page,
  }) => {
    for (const [path, sel, src] of [
      ['/', 'form[data-audit-form]', '/'],
      ['/free-audit', 'form[data-audit-form]', '/free-audit'],
      ['/contact', 'form[data-contact-form]', '/contact'],
    ] as const) {
      await page.goto(path);
      const f = page.locator(sel);
      await expect(f.locator('input[name="source_page"]')).toHaveValue(src);
      const hp = f.locator('input[name="company_site"]');
      await expect(hp).toHaveAttribute('tabindex', '-1');
      await expect(f.locator('.hp')).toHaveAttribute('aria-hidden', 'true');
      expect(await hp.evaluate((e) => e.getBoundingClientRect().right)).toBeLessThan(0);
      await expect(f.locator('.form-nojs-err')).toBeHidden();
    }
    // the placeholder key loads no third-party script
    await page.locator('form[data-contact-form] input[name="name"]').focus();
    await page.waitForTimeout(200);
    expect(
      await page.evaluate(() =>
        [...document.scripts].some((s) => s.src.includes('challenges.cloudflare.com')),
      ),
    ).toBe(false);
  });

  test('a server 400 shows on its field, not as a toast', async ({ page }) => {
    await page.route('**/api/audit', (r) =>
      r.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, field: 'city', message: 'Use 2 to 60 characters.' }),
      }),
    );
    await page.goto('/free-audit');
    const f = page.locator('form[data-audit-form]');
    await f.getByRole('checkbox').check();
    await f.getByLabel('Business name').fill('Smile Dental');
    await f.getByLabel('WhatsApp number').fill('9876543210');
    await f.getByLabel('WhatsApp number').blur();
    await f.locator('button[type="submit"]').click();
    const city = f.getByLabel('City');
    await expect(city).toHaveAttribute('aria-invalid', 'true');
    await expect(city).toBeFocused();
    await expect(page.locator('#f-city-err')).toContainText('Use 2 to 60 characters.');
    await expect(page.locator('.toast')).toHaveCount(0);
  });

  test('track() beacons to /api/e', async ({ page }) => {
    const sent: string[] = [];
    await page.route('**/api/e', (r) => {
      sent.push(r.request().postData() ?? '');
      return r.fulfill({ status: 204 });
    });
    await page.goto('/pricing');
    await page
      .locator('[data-event="whatsapp_click"]')
      .first()
      .evaluate((a) => {
        a.addEventListener('click', (e) => e.preventDefault(), { once: true });
        (a as HTMLElement).click();
      });
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    const body = JSON.parse(sent[0] ?? '{}');
    expect(body).toMatchObject({ name: 'whatsapp_click', path: '/pricing' });
  });
});

test.describe('no-JS fallback (§17.1)', () => {
  test.use({ javaScriptEnabled: false });

  test('?sent=1 shows the confirmation in the form’s place', async ({ page }) => {
    for (const [path, id, sel] of [
      ['/free-audit', 'audit-sent', 'form[data-audit-form]'],
      ['/', 'audit-sent', 'form[data-audit-form]'],
      ['/contact', 'contact-sent', 'form[data-contact-form]'],
    ] as const) {
      await page.goto(`${path}?sent=1#${id}`);
      await expect(page.locator(`#${id}`)).toBeVisible();
      await expect(page.locator(sel)).toBeHidden();
    }
  });

  test('?error= shows the notice and keeps the form', async ({ page }) => {
    await page.goto('/contact?error=name#contact-error');
    await expect(page.locator('#contact-error')).toBeVisible();
    await expect(page.locator('#contact-error')).toContainText("Couldn't send.");
    await expect(page.locator('form[data-contact-form]')).toBeVisible();
  });

  test('forms post natively to the Worker', async ({ page }) => {
    await page.goto('/free-audit');
    await expect(page.locator('form[data-audit-form]')).toHaveAttribute('action', '/api/audit');
    await expect(page.locator('form[data-audit-form]')).toHaveAttribute('method', 'post');
  });
});
