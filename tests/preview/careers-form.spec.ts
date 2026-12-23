import { test, expect, type Page, type Route } from '@playwright/test';
import careers from '../../content/careers.json' with { type: 'json' };
import { careersEmail } from '../../src/lib/emails';
import { expectNoViolations, INTERN, OPEN } from './roles';

// Release 2 §3.4, §7.4: the application form in the browser, with the endpoint mocked.
const { form } = careers;
type Code = keyof typeof form.errors;
const says = (code: Code) => form.errors[code].replace('{email}', careersEmail);
const API = '**/api/careers/apply';

const pdf = (size = 319_488, head = '%PDF-1.7\n') => ({
  name: 'asha-rao.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.concat([Buffer.from(head, 'latin1'), Buffer.alloc(size - head.length)]),
});
const GOOD = {
  name: 'Asha Rao',
  email: 'Asha@Example.com',
  link: 'https://github.com/asha',
  message: 'I have built three accessible sites with Astro and would like to do that here.',
};
const field = (page: Page, name: string) => page.locator(`#f-${name}`);
const error = (page: Page, name: string) => page.locator(`#f-${name}-err`);
const submit = (page: Page) => page.locator('[data-apply-form] button[type="submit"]');
const events = (page: Page) =>
  page.evaluate(() => (window.__aerionEvents ?? []).map((e) => ({ name: e.name, props: e.props })));

async function open(page: Page, path = OPEN) {
  await page.goto(path);
  await expect(page.locator('[data-apply-form][data-ready]')).toBeAttached();
}
async function fill(page: Page) {
  for (const [k, v] of Object.entries(GOOD)) await field(page, k).fill(v);
  await page.locator('input[name="consent"]').check();
}
/** what the browser sent, as the Worker would read it */
async function sent(route: Route) {
  const headers = { 'Content-Type': route.request().headers()['content-type'] ?? '' };
  const body = new Uint8Array(route.request().postDataBuffer() ?? []);
  return new Response(body, { headers }).formData();
}

test('each field explains its own problem when it is left, and stops when it is fixed', async ({
  page,
}) => {
  await open(page);
  const cases: [keyof typeof GOOD, string, Code][] = [
    ['name', 'A', 'name'],
    ['email', 'a@b', 'email'],
    ['link', 'http://x.com', 'link'],
    ['link', 'https://nodot', 'link'],
    ['message', 'x'.repeat(39), 'messageShort'],
    ['message', 'x'.repeat(1501), 'messageLong'],
  ];
  for (const [name, bad, code] of cases) {
    const f = field(page, name);
    await f.fill(bad);
    await f.blur();
    await expect(error(page, name)).toHaveText(says(code));
    await expect(f).toHaveAttribute('aria-invalid', 'true');
    expect(await f.getAttribute('aria-describedby')).toContain(`f-${name}-err`);
    await f.fill(GOOD[name]);
    await f.blur();
    await expect(error(page, name)).toBeHidden();
    await expect(f).not.toHaveAttribute('aria-invalid', 'true');
  }
});

test('sending an empty form shows every problem and moves to the first', async ({ page }) => {
  let calls = 0;
  await page.route(API, (r) => (calls++, r.abort()));
  await open(page);
  await submit(page).click();
  for (const [name, code] of [
    ['name', 'name'],
    ['email', 'email'],
    ['link', 'needResumeOrLink'],
    ['message', 'messageShort'],
    ['consent', 'consent'],
  ] as const)
    await expect(error(page, name)).toHaveText(says(code));
  await expect(field(page, 'name')).toBeFocused();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectNoViolations(page, 'the form with every message shown');
  // the first one left is where the next try goes
  await field(page, 'name').fill(GOOD.name);
  await submit(page).click();
  await expect(field(page, 'email')).toBeFocused();
  expect(calls).toBe(0);
});

test('a wrong or large file is refused at once; a good one can be removed', async ({ page }) => {
  await open(page);
  const input = field(page, 'resume');
  const name = page.locator('[data-file-name]');
  const remove = page.getByRole('button', { name: form.fields.resume.remove });
  for (const [file, code] of [
    [{ name: 'cv.png', mimeType: 'image/png', buffer: Buffer.from('%PDF-') }, 'resumeType'],
    [pdf(900, '\x89PNG\r\n'), 'resumeType'],
    [pdf(2_097_153), 'resumeSize'],
  ] as const) {
    await input.setInputFiles(file);
    await expect(error(page, 'resume')).toHaveText(says(code));
    await expect(name).toHaveText('');
    await expect(remove).toBeHidden();
    // it is not sent with the form either
    expect(await input.evaluate((i) => (i as HTMLInputElement).files?.length)).toBe(0);
  }
  await input.setInputFiles(pdf(2_097_152));
  await expect(error(page, 'resume')).toBeHidden();
  await expect(name).toHaveText('asha-rao.pdf, 2.0 MB');
  await input.setInputFiles(pdf());
  await expect(name).toHaveText('asha-rao.pdf, 312 KB');
  await remove.click();
  await expect(name).toHaveText('');
  await expect(remove).toBeHidden();
  await expect(input).toBeFocused();
  // a resume settles "a resume or a link"
  await submit(page).click();
  await expect(error(page, 'link')).toHaveText(says('needResumeOrLink'));
  await input.setInputFiles(pdf());
  await expect(error(page, 'link')).toBeHidden();
});

test('the counter follows the message as Postgres will count it', async ({ page }) => {
  await open(page);
  const counter = page.locator('#f-message-count');
  await expect(counter).toHaveText('0 / 1,500');
  await field(page, 'message').fill('  two words\n\n ');
  await expect(counter).toHaveText('9 / 1,500');
  await field(page, 'message').fill('🙂'.repeat(1200));
  await expect(counter).toHaveText('1,200 / 1,500');
});

for (const motion of ['no-preference', 'reduce'] as const)
  test(`a good application is sent once and thanked (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const got: FormData[] = [];
    await page.route(API, async (route) => {
      expect(route.request().headers()['accept']).toBe('application/json');
      got.push(await sent(route));
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({ json: { ok: true } });
    });
    await open(page);
    await fill(page);
    await field(page, 'resume').setInputFiles(pdf());
    const width = (await submit(page).boundingBox())?.width ?? 0;
    await submit(page).dblclick();
    await expect(submit(page)).toHaveText(form.pending);
    await expect(submit(page)).toHaveAttribute('aria-disabled', 'true');
    expect(Math.abs(((await submit(page).boundingBox())?.width ?? 0) - width)).toBeLessThan(1);

    const card = page.locator('[data-apply-done]');
    await expect(card.locator('h2')).toHaveText(form.success.title);
    await expect(card.locator('h2')).toBeFocused();
    await expect(card.locator('h2')).toBeInViewport();
    await expect(card.locator('p')).toHaveText(
      form.success.body.replace('{firstName}', 'Asha').replace('{email}', 'asha@example.com'),
    );
    await expect(page.locator('[data-apply-form]')).toBeHidden();
    await expectNoViolations(page, 'the success card');

    expect(got).toHaveLength(1);
    const resume = got[0]?.get('resume');
    expect(resume instanceof File && [resume.name, resume.type, resume.size]).toEqual([
      'asha-rao.pdf',
      'application/pdf',
      319_488,
    ]);
    got[0]?.delete('resume');
    expect(Object.fromEntries(got[0] ?? [])).toEqual({
      ...GOOD,
      role: 'open-application',
      area: careers.openApplication.areas[0],
      company_website: '',
      consent: 'on',
    });
    // §17.5: that it began, and the role; nothing about the person
    expect((await events(page)).filter((e) => e.name.startsWith('careers_'))).toEqual([
      { name: 'careers_apply_start', props: {} },
      { name: 'careers_apply_success', props: { role: 'open-application' } },
    ]);
  });

test('when it cannot be sent, the reason shows and nothing typed is lost', async ({ page }) => {
  const answers: [(r: Route) => Promise<void>, Code][] = [
    [(r) => r.fulfill({ status: 429, json: { ok: false, errors: { form: 'rate' } } }), 'rate'],
    [(r) => r.fulfill({ status: 503, body: 'down' }), 'generic'],
    [(r) => r.abort(), 'generic'],
    [(r) => r.fulfill({ status: 422, json: { errors: { turnstile: 'generic' } } }), 'generic'],
  ];
  let next = answers[0]?.[0];
  await page.route(API, (r) => next?.(r));
  await open(page);
  await fill(page);
  await field(page, 'resume').setInputFiles(pdf());
  const note = page.locator('[data-form-error]');
  for (const [answer, code] of answers) {
    next = answer;
    await submit(page).click();
    await expect(submit(page)).toHaveText(form.submit);
    await expect(note).toHaveText(says(code));
    await expect(note.locator('a')).toHaveCount(code === 'generic' ? 1 : 0);
    await expect(submit(page)).not.toHaveAttribute('aria-disabled');
    for (const [k, v] of Object.entries(GOOD)) await expect(field(page, k)).toHaveValue(v);
    await expect(page.locator('[data-file-name]')).toHaveText('asha-rao.pdf, 312 KB');
  }
  // a problem the server finds in a field goes to that field
  next = (r) => r.fulfill({ status: 422, json: { ok: false, errors: { email: 'email' } } });
  await submit(page).click();
  await expect(error(page, 'email')).toHaveText(says('email'));
  await expect(field(page, 'email')).toBeFocused();
  await expect(note).toBeHidden();
});

test('the open application asks for an area and what the person wants to do', async ({ page }) => {
  let area: FormDataEntryValue | null = null;
  await page.route(API, async (route) => {
    area = (await sent(route)).get('area');
    await route.fulfill({ json: { ok: true } });
  });
  await open(page, OPEN);
  await expect(page.getByLabel(form.fields.messageOpen.label)).toBeVisible();
  await expect(page.locator('.car-for')).toHaveCount(0);
  const select = page.getByLabel(form.fields.area.label);
  await expect(select.locator('option')).toHaveText(careers.openApplication.areas);
  await fill(page);
  await select.selectOption('Operations');
  await submit(page).click();
  await expect(page.locator('[data-apply-done] h2')).toBeFocused();
  expect(area).toBe('Operations');
});

test('the whole form works by keyboard alone', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'a desktop keyboard');
  await page.route(API, (r) => r.fulfill({ json: { ok: true } }));
  await open(page);
  /** Tab until the element has focus, the way a person would */
  const tabTo = async (selector: string) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((s) => document.activeElement?.matches(s), selector)) return;
    }
    throw new Error(`${selector} was not reached with Tab`);
  };
  for (const name of ['name', 'email', 'link'] as const) {
    await tabTo(`#f-${name}`);
    await page.keyboard.type(GOOD[name]);
  }
  // the file button is the browser's own control, with our button showing its focus
  await tabTo('#f-resume');
  await expect(page.locator('[data-file-choose]')).toHaveCSS('outline-style', 'solid');
  await field(page, 'resume').setInputFiles(pdf());
  await tabTo('[data-file-remove]');
  await page.keyboard.press('Enter');
  await expect(field(page, 'resume')).toBeFocused();
  await tabTo('#f-message');
  await page.keyboard.type(GOOD.message);
  await tabTo('input[name="consent"]');
  await page.keyboard.press('Space');
  await tabTo('[data-apply-form] button[type="submit"]');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-apply-done] h2')).toBeFocused();
});

test('the text and the file a reload puts back are counted, shown and sent', async ({ page }) => {
  // a browser puts them back after the script has run, before `pageshow`, with no input event
  await page.addInitScript((message) => {
    addEventListener('DOMContentLoaded', () => {
      const files = new DataTransfer();
      const text = '%PDF-1.7\n'.padEnd(319_488, ' ');
      files.items.add(new File([text], 'asha-rao.pdf', { type: 'application/pdf' }));
      const resume = document.querySelector<HTMLInputElement>('#f-resume');
      const words = document.querySelector<HTMLTextAreaElement>('#f-message');
      if (resume) resume.files = files.files;
      if (words) words.value = message;
    });
  }, GOOD.message);
  let body: FormData | undefined;
  await page.route(API, async (route) => {
    body = await sent(route);
    await route.fulfill({ json: { ok: true } });
  });
  await open(page);
  await expect(page.locator('#f-message-count')).toHaveText(`${GOOD.message.length} / 1,500`);
  await expect(page.locator('[data-file-name]')).toHaveText('asha-rao.pdf, 312 KB');
  await field(page, 'name').fill(GOOD.name);
  await field(page, 'email').fill(GOOD.email);
  await page.locator('input[name="consent"]').check();
  // no link: the resume that came back is enough
  await submit(page).click();
  await expect(page.locator('[data-apply-done] h2')).toBeVisible();
  expect((body?.get('resume') as File).name).toBe('asha-rao.pdf');
  expect(body?.get('message')).toBe(GOOD.message);
});

const STUDENT = {
  name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '98765 43210',
  city: 'Nagpur, Goa',
  college: 'City College',
  course: 'BCom',
  message: GOOD.message,
  skills: 'Spreadsheets, interviews and one college survey.',
  availability: 'From 5 January, 15 hours a week',
};

test('an internship asks for studies, the resume and the unpaid box, and sends them all', async ({
  page,
}) => {
  const got: FormData[] = [];
  await page.route(API, async (route) => {
    got.push(await sent(route));
    await route.fulfill({ json: { ok: true } });
  });
  await open(page, INTERN);
  await expect(page.locator('.car-for')).toContainText(await page.locator('h1').innerText());
  await submit(page).click();
  for (const [name, code] of [
    ['name', 'name'],
    ['email', 'email'],
    ['phone', 'phone'],
    ['city', 'city'],
    ['college', 'college'],
    ['course', 'course'],
    ['year', 'year'],
    ['resume', 'needResume'],
    ['message', 'messageShort'],
    ['skills', 'skillsShort'],
    ['availability', 'availability'],
    ['unpaid', 'unpaid'],
    ['consent', 'consent'],
  ] as const)
    await expect(error(page, name), name).toHaveText(says(code));
  await expect(field(page, 'name')).toBeFocused();
  await expect(error(page, 'link')).toBeHidden();
  await expect(error(page, 'portfolio')).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectNoViolations(page, 'the internship form with every message shown');
  expect(got).toHaveLength(0);

  for (const [k, v] of Object.entries(STUDENT)) await field(page, k).fill(v);
  await field(page, 'resume').setInputFiles(pdf());
  await expect(error(page, 'resume')).toBeHidden();
  await field(page, 'year').selectOption('Second year');
  await expect(error(page, 'year')).toBeHidden();
  await page.locator('input[name="unpaid"]').check();
  await expect(error(page, 'unpaid')).toBeHidden();
  await page.locator('input[name="consent"]').check();
  await submit(page).click();
  await expect(page.locator('[data-apply-done] h2')).toBeFocused();
  expect(got).toHaveLength(1);
  expect(got[0]?.get('resume') instanceof File).toBe(true);
  got[0]?.delete('resume');
  expect(Object.fromEntries(got[0] ?? [])).toEqual({
    ...STUDENT,
    role: INTERN.split('/').pop(),
    company_website: '',
    link: '',
    portfolio: '',
    year: 'Second year',
    unpaid: 'on',
    consent: 'on',
  });
});

test('from the card beside a role, the keyboard goes on into its form', async ({
  page,
  isMobile,
}) => {
  test.skip(!!isMobile, 'a desktop keyboard');
  await open(page, INTERN);
  await page.locator('.car-card a').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#apply-h')).toBeInViewport();
  for (const name of ['name', 'email', 'phone', 'city', 'college', 'course', 'year', 'link']) {
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      if (await field(page, name).evaluate((el) => el === document.activeElement)) break;
    }
    await expect(field(page, name)).toBeFocused();
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the browser sends the form itself and lands on the confirmation', async ({ page }) => {
    let got: FormData | undefined;
    await page.route(API, async (route) => {
      got = await sent(route);
      await route.fulfill({ status: 303, headers: { Location: '/careers/applied' } });
    });
    await page.goto(OPEN);
    await fill(page);
    await field(page, 'resume').setInputFiles(pdf());
    await submit(page).click();
    await expect(page).toHaveURL(/\/careers\/applied$/);
    await expect(page.locator('h1')).toHaveText(form.successPlain.title);
    await expect(page.locator('main')).toContainText(form.successPlain.body);
    await expect(page.locator('main a')).toHaveAttribute('href', '/careers');
    expect(got?.get('role')).toBe('open-application');
    expect(got?.get('resume') instanceof File).toBe(true);
  });

  test('each code in the address shows its message above the form', async ({ page }) => {
    await page.goto(OPEN);
    for (const code of Object.keys(form.errors) as Code[])
      await expect(page.locator(`#apply-${code}`)).toBeHidden();
    for (const code of Object.keys(form.errors) as Code[]) {
      await page.goto(`${OPEN}?error=${code}#apply-${code}`);
      await expect(page.locator(`#apply-${code}`)).toBeVisible();
      await expect(page.locator(`#apply-${code}`)).toHaveText(says(code));
    }
    await expect(page.locator('[data-apply-form]')).toBeVisible();
    await expect(page.locator('[data-file-choose]')).toBeHidden();
  });
});
