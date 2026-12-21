/**
 * §7.11 Validation: on blur and on submit, never while typing. Errors go in the field's
 * `.err` element (linked by aria-describedby) and set aria-invalid. Messages: D-026.
 */
export const IN_MOBILE = /^[6-9]\d{9}$/;

export const MESSAGES = {
  required: 'Please fill this in.',
  mobile: 'Enter a 10-digit Indian mobile number.',
  url: 'Enter a full link, starting with https://',
  consent: 'Please tick this box to continue.',
  contact: 'Enter a 10-digit WhatsApp number or an email address.',
} as const;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Returns an error message, or '' when the value is valid. */
export function check(el: Control): string {
  const v = el.value.trim();
  if (el instanceof HTMLInputElement && el.type === 'checkbox') {
    return el.required && !el.checked ? MESSAGES.consent : '';
  }
  if (!v) return el.required ? MESSAGES.required : '';
  if (el.dataset['mobile'] !== undefined && !IN_MOBILE.test(v.replace(/\s+/g, ''))) {
    return MESSAGES.mobile;
  }
  // "WhatsApp or email" (§14.6): either a 10-digit Indian mobile (+91 optional) or an email
  if (
    el.dataset['contact'] !== undefined &&
    !IN_MOBILE.test(v.replace(/[\s-]+/g, '').replace(/^(\+?91)(?=\d{10}$)/, '')) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
  ) {
    return MESSAGES.contact;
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
