/** §4.5 Indian number formatting. Always en-IN grouping: ₹21,999 and ₹1,00,000. */
const inrFormat = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const numFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹21,999 */
export const inr = (n: number): string => inrFormat.format(n);

/** 1,00,000 (no symbol) */
export const num = (n: number): string => numFormat.format(n);

/** Two-digit section index, e.g. pad2(4) === '04'. */
export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** URL slug: "[Name] Classes, Karve Nagar" → "name-classes-karve-nagar". */
export const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[[\]]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const inr2Format = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** ₹57.50 (paise shown: the message-cost breakdown, §14.2) */
export const inr2 = (n: number): string => inr2Format.format(n);
