import { test, expect, type Page } from '@playwright/test';

// §17.1: Cloudflare accepts a Turnstile token once, so a form that failed to send must get a new
// one before it is sent again. The widget stays off on local hosts: the built pages are served
// here under another host name, with a stand-in for Cloudflare's script that numbers its tokens.
const HOST = 'http://site.test';
const WIDGET = `window.turnstile = {
  n: 0,
  render(el) {
    el.innerHTML = '<input type="hidden" name="cf-turnstile-response">';
    this.input = el.firstChild;
    this.reset('w');
    return 'w';
  },
  reset(id) { if (id === 'w') this.input.value = 'token-' + ++this.n; },
};`;

const audit = async (page: Page) => {
  await page.fill('form[data-audit-form] [name="biz"]', 'Smile Dental');
  await page.fill('form[data-audit-form] [name="city"]', 'Nashik');
  await page.fill('form[data-audit-form] [name="email"]', 'owner@example.com');
  await page.check('form[data-audit-form] [name="consent"]');
};
const contact = async (page: Page) => {
  await page.fill('form[data-contact-form] [name="name"]', 'Asha Rao');
  await page.fill('form[data-contact-form] [name="email"]', 'asha@example.com');
  await page.fill('form[data-contact-form] [name="message"]', 'Hello there');
  await page.check('form[data-contact-form] [name="consent"]');
};

const application = async (page: Page) => {
  await page.fill('form[data-apply-form] [name="name"]', 'Asha Rao');
  await page.fill('form[data-apply-form] [name="email"]', 'asha@example.com');
  await page.fill('form[data-apply-form] [name="link"]', 'https://github.com/asha');
  await page.fill('form[data-apply-form] [name="message"]', 'I would like to build. '.repeat(3));
  await page.check('form[data-apply-form] [name="consent"]');
};

for (const [path, api, fill] of [
  ['/free-audit', '/api/audit', audit],
  ['/contact', '/api/contact', contact],
  ['/careers/open-application', '/api/careers/apply', application],
] as const) {
  test(`${path}: a failed send is retried with a new token`, async ({ page, baseURL }) => {
    const tokens: string[] = [];
    await page.route(`${HOST}/**`, async (route) => {
      const { pathname, search } = new URL(route.request().url());
      if (pathname !== api)
        return route.fulfill({ response: await route.fetch({ url: baseURL + pathname + search }) });
      const body = route.request().postDataBuffer()?.toString() ?? '';
      tokens.push(/cf-turnstile-response"\s+([\w-]+)/.exec(body)?.[1] ?? 'none');
      const ok = tokens.length > 1;
      return route.fulfill({ status: ok ? 200 : 500, json: { ok } });
    });
    await page.route('https://challenges.cloudflare.com/**', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: WIDGET }),
    );
    await page.goto(HOST + path);
    await fill(page);
    const submit = page.locator(`form[action="${api}"] button[type="submit"]`);
    await submit.click();
    await expect.poll(() => tokens).toEqual(['token-1']);
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect.poll(() => tokens).toEqual(['token-1', 'token-2']);
  });
}
