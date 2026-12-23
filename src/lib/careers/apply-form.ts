/**
 * Release 2 §3.4: the application form with JavaScript. Fields are checked on blur and on submit
 * with the module the Worker uses, a chosen file is checked at once, and the answer shows in
 * place: the success card, each problem under its field, or a message by the button. What the
 * person typed is never cleared. Every text is in the page already (ApplyForm.astro).
 */
import { track } from '../analytics';
import { num } from '../format';
import { pulse } from '../motion/micro';
import { showConfirmation } from '../ui/confirm';
import { initTurnstile, resetTurnstile } from '../ui/turnstile';
import { show } from '../ui/validate';
import {
  FIELDS,
  HEAD_BYTES,
  count,
  email,
  line,
  resumeError,
  text,
  validate,
  type Application,
  type Code,
  type Errors,
  type Field,
  type Lists,
  type Resume,
} from '../careers-schema';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
interface Reply {
  ok: boolean;
  errors: Errors & { form?: Code; turnstile?: Code };
}

/** a 2 MB resume on a slow phone connection takes a while; after this the person can try again */
const SEND_LIMIT = 120_000;
const MB = 1_048_576;
/** a choice is checked when it is made, not only when the field is left */
const LIVE: Field[] = ['year', 'area', 'unpaid', 'consent'];
/** 312 KB or 1.4 MB, counted as the 2 MB limit counts */
const fileSize = (n: number): string =>
  n < MB ? `${num(Math.max(1, Math.round(n / 1024)))} KB` : `${(n / MB).toFixed(1)} MB`;

export function initApplyForm(form: HTMLFormElement): void {
  const panel = form.closest<HTMLElement>('[data-apply]');
  const $ = <T extends HTMLElement>(sel: string) => panel?.querySelector<T>(sel) ?? null;
  const btn = $<HTMLButtonElement>('button[type="submit"]');
  const file = $<HTMLInputElement>('input[type="file"]');
  const fileName = $('[data-file-name]');
  const remove = $<HTMLButtonElement>('[data-file-remove]');
  const note = $('[data-form-error]');
  const counter = $('[data-count]');
  const body = $('[data-apply-body]');
  const done = $('[data-apply-done]');
  if (!panel || !btn || !file || !fileName || !remove || !note || !counter || !body || !done)
    return;

  const control = (f: Field) => form.elements.namedItem(f) as Control | null;
  const area = control('area');
  const values = (el: Control | null) =>
    el instanceof HTMLSelectElement
      ? [...el.options].flatMap((o) => (o.value ? [o.value] : []))
      : [];
  /** the page asks for what the role needs, so its fields say which rules hold */
  const lists: Lists = {
    areas: values(area),
    years: values(control('year')),
    asks: [
      ...(control('college') ? (['student'] as const) : []),
      ...(control('unpaid') ? (['unpaid'] as const) : []),
    ],
  };

  let resume: Resume | null = null;
  let reading: Promise<void> = Promise.resolve();
  let pending = false;

  const read = (): Application => {
    const data = new FormData(form);
    const of = (f: Field) => {
      const v = data.get(f);
      return typeof v === 'string' ? v : '';
    };
    return {
      role: of('role'),
      name: of('name'),
      email: of('email'),
      area: of('area'),
      link: of('link'),
      message: of('message'),
      consent: data.has('consent'),
      resume,
      phone: of('phone'),
      city: of('city'),
      college: of('college'),
      course: of('course'),
      year: of('year'),
      portfolio: of('portfolio'),
      skills: of('skills'),
      availability: of('availability'),
      unpaid: data.has('unpaid'),
    };
  };

  /** the message of a code, as ApplyForm.astro rendered it; anything without one is `generic` */
  const message = (code: Code) => $(`#apply-${code}`) ?? $('#apply-generic');
  const put = (f: Field, code?: Code) => {
    const el = control(f);
    if (el) show(el, code ? (message(code)?.textContent.trim() ?? '') : '');
  };
  /** Shows each problem under its field and moves to the first. False when there is none. */
  const place = (errors: Errors): boolean => {
    const visible = FIELDS.filter((f) => f !== 'role' && control(f));
    for (const f of visible) put(f, errors[f]);
    const first = visible.find((f) => errors[f]);
    if (first) control(first)?.focus();
    return first !== undefined;
  };
  /** a problem with no field: the text next to the button, with its email link */
  const general = (code: Code | null) => {
    note.hidden = !code;
    note
      .querySelector('span')
      ?.replaceChildren(...(code ? (message(code)?.cloneNode(true).childNodes ?? []) : []));
  };

  // the native file input stays, for the keyboard and assistive tech, behind a button like ours
  file.classList.add('visually-hidden');
  $('[data-file-choose]')?.removeAttribute('hidden');
  const showFile = (f: File | null) => {
    fileName.textContent = f ? `${f.name}, ${fileSize(f.size)}` : '';
    remove.hidden = !f;
  };
  const choose = async () => {
    const f = file.files?.[0] ?? null;
    let code: Code | undefined;
    let next: Resume | null = null;
    if (f) {
      try {
        const head = new Uint8Array(await f.slice(0, HEAD_BYTES).arrayBuffer());
        next = { size: f.size, type: f.type, head };
        code = resumeError(next);
      } catch {
        code = 'resumeType'; // the file cannot be read, so it cannot be sent either
      }
      if (file.files?.[0] !== f) return; // another file was chosen meanwhile
    }
    if (code) file.value = '';
    resume = code ? null : next;
    showFile(resume ? f : null);
    put('resume', code);
    if (resume && validate(read(), lists).link === undefined) put('link');
  };
  file.addEventListener('change', () => {
    reading = choose();
  });
  remove.addEventListener('click', () => {
    file.value = '';
    reading = choose();
    file.focus();
  });

  const words = control('message');
  let quiet = 0;
  const recount = () => {
    counter.textContent = (counter.dataset['count'] ?? '').replace(
      '{n}',
      num(count(text(words?.value ?? ''))),
    );
    // the number changes with every key; a screen reader hears it only after a pause
    clearTimeout(quiet);
    counter.setAttribute('aria-live', 'off');
    quiet = window.setTimeout(() => counter.setAttribute('aria-live', 'polite'), 800);
  };
  words?.addEventListener('input', recount);
  // after a reload the browser may put the text and the file back
  addEventListener('pageshow', () => {
    recount();
    if (file.files?.length) reading = choose();
  });

  // A message that appears on blur moves the button, and the tap that caused the blur would miss
  // it. Submit checks every field anyway. On a touch screen the blur comes after pointerup.
  let pressing = false;
  btn.addEventListener('pointerdown', () => (pressing = true));
  for (const end of ['pointerup', 'pointercancel'])
    addEventListener(end, () => setTimeout(() => (pressing = false), 500));
  const fieldOf = (e: Event) => FIELDS.find((f) => control(f) === e.target);
  form.addEventListener('focusout', (e) => {
    const f = fieldOf(e);
    if (!f || f === 'resume' || pressing || pending) return;
    const code = validate(read(), lists)[f];
    // "a resume or a link" waits for submit: the resume comes after the link
    if (code !== 'needResumeOrLink') put(f, code);
  });
  form.addEventListener('change', (e) => {
    const f = fieldOf(e);
    if (f && LIVE.includes(f)) put(f, validate(read(), lists)[f]);
  });
  form.addEventListener('focusin', () => track('careers_apply_start'), { once: true });

  const label = btn.textContent;
  const busy = (on: boolean) => {
    pending = on;
    btn.style.minWidth = on ? `${btn.offsetWidth}px` : '';
    btn.textContent = on ? (btn.dataset['pending'] ?? label) : label;
    if (on) btn.setAttribute('aria-disabled', 'true');
    else btn.removeAttribute('aria-disabled');
    form.setAttribute('aria-busy', String(on));
  };

  const send = async (): Promise<Reply> => {
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout?.(SEND_LIMIT) ?? null,
      });
      const reply = (await res.json()) as Partial<Reply>;
      return { ok: res.ok && reply.ok === true, errors: reply.errors ?? {} };
    } catch {
      return { ok: false, errors: {} };
    }
  };

  form.noValidate = true; // the browser's own messages are for when this script is not here
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (pending) return;
    pending = true;
    general(null);
    await reading;
    const a = read();
    if (place(validate(a, lists))) {
      pending = false;
      return;
    }
    busy(true);
    const reply = await send();
    busy(false);
    if (!reply.ok) {
      resetTurnstile(form);
      if (!place(reply.errors)) general(reply.errors.form === 'rate' ? 'rate' : 'generic');
      return;
    }
    pending = true; // sent: the form is on its way out
    track('careers_apply_success', { role: a.role });
    const thanks = done.querySelector<HTMLElement>('[data-text]');
    if (thanks)
      thanks.textContent = (thanks.dataset['text'] ?? '')
        .replace('{firstName}', () => line(a.name).split(' ')[0] ?? '')
        .replace('{email}', () => email(a.email));
    await showConfirmation(body, done);
    const beacon = done.querySelector<HTMLElement>('[data-done-bcn] b');
    if (beacon) pulse(beacon, { scale: 2.4 });
  });
  initTurnstile(form);
  form.dataset['ready'] = '1';
}
