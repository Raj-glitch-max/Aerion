/**
 * §13 item 3 configurator maths, pure so tests can run it table-driven.
 * total = BASE[pkg] + Σ add-ons (unless included in Growth Plus) + pages × 1,500 + cities × 2,500;
 * the advance is Math.round(total × 0.5) and the balance is the rest.
 */
import pricing from '../../../content/pricing.json' with { type: 'json' };
import { inr } from '../format';

export type Vert = 'clinic' | 'coaching' | 'other';
export const VERTS: Vert[] = ['clinic', 'coaching', 'other'];
export const PAGE_EACH = 1500;
export const CITY_EACH = 2500;
export const STEP_MIN = 0;
export const STEP_MAX = 10;
/** Growth Plus is the package that includes the `inPlus` add-ons */
export const PLUS = 2;

export interface Addon {
  id: string;
  name: string;
  hint: string;
  price: number;
  inPlus: boolean;
}
export const ADDONS: Addon[] = pricing.ADDONS;
export const BASE: number[] = pricing.BASE;
export const NAMES: Record<Vert, string[]> = pricing.NAMES;

export interface QuoteState {
  vert: Vert;
  pkg: number;
  add: Record<string, boolean>;
  pages: number;
  city: number;
}
export interface Line {
  id: string;
  name: string;
  price: number;
}
export interface Quote {
  lines: Line[];
  total: number;
  advance: number;
  balance: number;
}

const clampStep = (n: number): number =>
  Math.min(STEP_MAX, Math.max(STEP_MIN, Math.round(Number.isFinite(n) ? n : 0)));

export const included = (pkg: number, a: Addon): boolean => pkg === PLUS && a.inPlus;

export function quote(s: QuoteState): Quote {
  const pkg = Math.min(BASE.length - 1, Math.max(0, s.pkg));
  const base = BASE[pkg] ?? 0;
  const lines: Line[] = [{ id: 'pkg', name: NAMES[s.vert][pkg] ?? '', price: base }];
  for (const a of ADDONS) {
    if (s.add[a.id] && !included(pkg, a)) lines.push({ id: a.id, name: a.name, price: a.price });
  }
  const pages = clampStep(s.pages);
  const city = clampStep(s.city);
  if (pages) lines.push({ id: 'pages', name: `Extra pages ×${pages}`, price: pages * PAGE_EACH });
  if (city)
    lines.push({ id: 'city', name: `City landing pages ×${city}`, price: city * CITY_EACH });
  const total = lines.reduce((t, l) => t + l.price, 0);
  const advance = Math.round(total * 0.5);
  return { lines, total, advance, balance: total - advance };
}

/** §17.3 configurator message format */
export function quoteMessage(q: Quote): string {
  return [
    'Hi AERION, here is my quote from your website:',
    ...q.lines.map((l) => `• ${l.name}: ${inr(l.price)}`),
    `Total: ${inr(q.total)} (50% to start: ${inr(q.advance)})`,
  ].join('\n');
}

/**
 * §17.3 `/contact?quote=<ids>`: vertical, package index, extra pages, city pages, then the add-on
 * ids, comma-separated. No personal data. `decodeQuote` checks every value against the known ids
 * and returns null for anything it does not recognise.
 */
export function encodeQuote(s: QuoteState): string {
  const add = ADDONS.filter((a) => s.add[a.id] && !included(s.pkg, a)).map((a) => a.id);
  return [s.vert, s.pkg, clampStep(s.pages), clampStep(s.city), ...add].join(',');
}

export function decodeQuote(raw: string | null): QuoteState | null {
  if (!raw || raw.length > 200) return null;
  const [vert, pkg, pages, city, ...rest] = raw.split(',');
  if (!VERTS.includes(vert as Vert)) return null;
  const int = (v: string | undefined, max: number): number | null =>
    v !== undefined && /^\d{1,2}$/.test(v) && Number(v) <= max ? Number(v) : null;
  const p = int(pkg, BASE.length - 1);
  const x = int(pages, STEP_MAX);
  const c = int(city, STEP_MAX);
  if (p === null || x === null || c === null) return null;
  const ids = new Set(ADDONS.map((a) => a.id));
  if (!rest.every((id) => ids.has(id))) return null;
  return {
    vert: vert as Vert,
    pkg: p,
    pages: x,
    city: c,
    add: Object.fromEntries(rest.map((id) => [id, true])),
  };
}

/** "Email this quote" (§17.3): subject "Quote request", body = the summary */
export const quoteMailto = (email: string, q: Quote): string =>
  `mailto:${email}?subject=${encodeURIComponent('Quote request')}&body=${encodeURIComponent(quoteMessage(q))}`;
