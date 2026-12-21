/**
 * §14.4 `?type=` preselects the audit form (D-090): clinic → Clinic, coaching → Coaching
 * institute. `whatsapp` (from /whatsapp-automation) is not a business type, so it leaves the
 * select alone and fills the hidden `interest` field instead. Unknown values do nothing.
 */
export const TYPE_PARAM: Record<string, string> = {
  clinic: 'Clinic',
  coaching: 'Coaching institute',
  restaurant: 'Restaurant',
};

export function presetType(form: HTMLFormElement, search: string): void {
  const t = new URLSearchParams(search).get('type');
  if (!t) return;
  const sel = form.querySelector<HTMLSelectElement>('select[name="type"]');
  const value = TYPE_PARAM[t];
  if (sel && value) sel.value = value;
  if (t === 'whatsapp') {
    const interest = form.querySelector<HTMLInputElement>('[data-interest]');
    if (interest) interest.value = 'whatsapp';
  }
}
