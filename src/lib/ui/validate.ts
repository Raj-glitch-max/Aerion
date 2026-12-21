/**
 * §7.11 Validation: on blur and on submit, never while typing. Errors go in the field's
 * `.err` element (linked by aria-describedby) and set aria-invalid. Messages: D-026.
 */
/** a plain email check; the Worker validates again (§17.1: max 254, lower-cased) */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MESSAGES = {
  required: 'Please fill this in.',
  email: 'Enter an email address, like name@example.com.',
  url: 'Enter a full link, starting with https://',
  consent: 'Please tick this box to continue.',
} as const;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Returns an error message, or '' when the value is valid. */
export function check(el: Control): string {
  const v = el.value.trim();
  if (el instanceof HTMLInputElement && el.type === 'checkbox') {
    return el.required && !el.checked ? MESSAGES.consent : '';
  }
  if (!v) return el.required ? MESSAGES.required : '';
  if (
    el instanceof HTMLInputElement &&
    el.type === 'email' &&
    (v.length > 254 || !EMAIL_RE.test(v))
  ) {
    return MESSAGES.email;
  }
  if (el instanceof HTMLInputElement && el.type === 'url' && !/^https?:\/\/\S+\.\S+/.test(v)) {
    return MESSAGES.url;
  }
  return '';
}

export function show(el: Control, msg: string): void {
  const id = el
    .getAttribute('aria-describedby')
    ?.split(' ')
    .find((x) => x.endsWith('-err'));
  const box = id ? document.getElementById(id) : null;
  if (msg) el.setAttribute('aria-invalid', 'true');
  else el.removeAttribute('aria-invalid');
  if (box) {
    box.hidden = !msg;
    const t = box.querySelector('.err-t');
    if (t) t.textContent = msg;
  }
}

export function initValidation(form: HTMLFormElement): void {
  if (form.dataset['ready']) return;
  form.dataset['ready'] = '1';
  form.noValidate = true;
  const controls = () => [...form.querySelectorAll<Control>('input, select, textarea')];
  form.addEventListener('focusout', (e) => {
    const el = e.target as Control;
    if (controls().includes(el)) show(el, check(el));
  });
  form.addEventListener('submit', (e) => {
    let first: Control | null = null;
    for (const el of controls()) {
      const msg = check(el);
      show(el, msg);
      if (msg && !first) first = el;
    }
    if (first) {
      e.preventDefault();
      e.stopImmediatePropagation();
      first.focus();
    }
  });
}
