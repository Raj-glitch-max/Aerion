/**
 * §17.1 / §17.2 server validation, mirroring the client (src/lib/ui/validate.ts). Pure: no I/O.
 * Returns the cleaned row or the first failing field with a message the client shows under it.
 */
export const IN_MOBILE = /^[6-9]\d{9}$/;
export const AUDIT_TYPES = ['Clinic', 'Coaching institute', 'Restaurant', 'Other'] as const;
export const MAPS_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'google.com', 'maps.google.com'];
export const TOPICS = ['', 'restaurants', 'services', 'local-services', 'whatsapp', 'custom'];
export const SOURCES: Record<string, string> = {
  home: '/',
  'free-audit': '/free-audit',
  contact: '/contact',
};
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

export const MESSAGES = {
  required: 'Please fill this in.',
  length: (min: number, max: number) => `Use ${min} to ${max} characters.`,
  type: 'Choose a business type from the list.',
  maps: 'Enter a Google Maps link, or leave it empty.',
  mobile: 'Enter a 10-digit Indian mobile number.',
  contact: 'Enter a 10-digit WhatsApp number or an email address.',
  consent: 'Please tick this box to continue.',
  message: 'Keep the message under 1,000 characters.',
} as const;

export type Fields = Record<string, string | boolean | undefined>;
export type Invalid = { ok: false; field: string; message: string };
type Valid<T> = { ok: true; row: T };

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const bad = (field: string, message: string): Invalid => ({ ok: false, field, message });
const yes = (v: unknown) => v === true || v === 'on' || v === 'true' || v === '1';

/** "+91 98765-43210" → "9876543210", or '' when it isn't an Indian mobile. */
export function mobile(v: string): string {
  const d = v.replace(/[\s()-]+/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '');
  return IN_MOBILE.test(d) ? d : '';
}

export function mapsUrl(v: string): boolean {
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.replace(/^www\./, '');
    if (h === 'maps.app.goo.gl' || h === 'maps.google.com') return true;
    if (h === 'goo.gl') return u.pathname.startsWith('/maps');
    if (h === 'google.com' || /^google\.[a-z.]+$/.test(h)) return u.pathname.startsWith('/maps');
    return false;
  } catch {
    return false;
  }
}

function len(field: string, v: string, min: number, max: number): Invalid | null {
  if (!v) return bad(field, MESSAGES.required);
  if (v.length < min || v.length > max) return bad(field, MESSAGES.length(min, max));
  return null;
}

function common(f: Fields) {
  const page = str(f['source_page']);
  const utm: Record<string, string> = {};
  for (const k of UTM) {
    const v = str(f[k]).slice(0, 100);
    if (v) utm[k] = v;
  }
  return {
    source_page: page.startsWith('/') ? page.slice(0, 200) : null,
    utm: Object.keys(utm).length ? utm : null,
  };
}

export interface AuditRow {
  biz: string;
  type: string;
  city: string;
  maps: string | null;
  wa: string;
  consent: true;
  source_page: string | null;
  utm: Record<string, string> | null;
  interest: string | null;
}

export function validateAudit(f: Fields): Valid<AuditRow> | Invalid {
  const biz = str(f['biz']);
  const e1 = len('biz', biz, 2, 120);
  if (e1) return e1;
  const type = str(f['type']);
  if (!(AUDIT_TYPES as readonly string[]).includes(type)) return bad('type', MESSAGES.type);
  const city = str(f['city']);
  const e2 = len('city', city, 2, 60);
  if (e2) return e2;
  const maps = str(f['maps']);
  if (maps && (maps.length > 300 || !mapsUrl(maps))) return bad('maps', MESSAGES.maps);
  const wa = mobile(str(f['wa']));
  if (!str(f['wa'])) return bad('wa', MESSAGES.required);
  if (!wa) return bad('wa', MESSAGES.mobile);
  if (!yes(f['consent'])) return bad('consent', MESSAGES.consent);
  const interest = str(f['interest']) === 'whatsapp' ? 'whatsapp' : null;
  return {
    ok: true,
    row: {
      biz,
      type,
      city,
      maps: maps || null,
      wa: `+91${wa}`,
      consent: true,
      interest,
      ...common(f),
    },
  };
}

export interface ContactRow {
  name: string;
  reach: string;
  message: string;
  topic: string | null;
  consent: true;
  source_page: string | null;
  utm: Record<string, string> | null;
}

export function validateContact(f: Fields): Valid<ContactRow> | Invalid {
  const name = str(f['name']);
  const e1 = len('name', name, 2, 80);
  if (e1) return e1;
  const raw = str(f['contact']);
  if (!raw) return bad('contact', MESSAGES.required);
  const m = mobile(raw);
  const email = raw.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
  if (!m && !email) return bad('contact', MESSAGES.contact);
  const message = str(f['msg']);
  if (!message) return bad('msg', MESSAGES.required);
  if (message.length > 1000) return bad('msg', MESSAGES.message);
  if (!yes(f['consent'])) return bad('consent', MESSAGES.consent);
  const topic = str(f['topic']);
  return {
    ok: true,
    row: {
      name,
      reach: m ? `+91${m}` : raw.toLowerCase(),
      message,
      topic: TOPICS.includes(topic) && topic ? topic : null,
      consent: true,
      ...common(f),
    },
  };
}
