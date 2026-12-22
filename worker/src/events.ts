/**
 * §17.5 `/api/e`: only the listed events, only their listed props, short scalar values. Anything
 * else is dropped, so no personal data can ride along (never an email address, FA §5). No cookies,
 * no IP stored.
 */
export const EVENTS: Record<string, string[]> = {
  cta_audit_click: ['section'],
  email_click: ['section'],
  audit_form_submit: ['source_page', 'type'],
  bot_demo_start: ['lang', 'vertical'],
  bot_demo_complete: ['lang', 'vertical'],
  lang_switch: ['page', 'lang'],
  faq_open: ['page', 'index'],
  work_filter: ['filter'],
  // Release 2 §3.4: that someone began an application, and which role was applied for
  careers_apply_start: [],
  careers_apply_success: ['role'],
};

export interface EventRow {
  name: string;
  props: Record<string, string | number>;
  path: string | null;
}

export function cleanEvent(body: unknown): EventRow | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const name = typeof b['name'] === 'string' ? b['name'] : '';
  const allowed = EVENTS[name];
  if (!allowed) return null;
  const raw = (b['props'] && typeof b['props'] === 'object' ? b['props'] : {}) as Record<
    string,
    unknown
  >;
  const props: Record<string, string | number> = {};
  for (const k of allowed) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v)) props[k] = v;
    else if (typeof v === 'string' && v.length <= 60 && !/\d{10}|@/.test(v)) props[k] = v;
  }
  const path =
    typeof b['path'] === 'string' && b['path'].startsWith('/') ? b['path'].slice(0, 200) : null;
  return { name, props, path };
}
