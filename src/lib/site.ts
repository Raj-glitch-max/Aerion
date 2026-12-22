/**
 * Site facts from content/site.json (spec §2.2, AERION_FINAL_ANSWERS.md §1): the one public email
 * address, the areas-served wording, the status line, the sign-off and the sourced constants. No
 * other file holds an address. There is no phone or WhatsApp number (FA §1.2).
 */
import site from '../../content/site.json' with { type: 'json' };

export const SITE = site;

/**
 * Release 2 §4.1: the one site address. `PUBLIC_SITE_URL` when it is set (in the shell or a .env
 * file), otherwise content/site.json → url, never with a trailing slash. astro.config.mjs applies
 * the same rule for `site`. A real domain later is a setting, not a code change.
 */
const envUrl =
  import.meta.env?.PUBLIC_SITE_URL ||
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[
    'PUBLIC_SITE_URL'
  ];
export const SITE_URL = (envUrl || site.url).trim().replace(/\/+$/, '');

/** Absolute URL of a site path: abs('/about') → `${SITE_URL}/about`, abs('/') → `${SITE_URL}/`. */
export const abs = (path = '/'): string => {
  const p = path.startsWith('/') ? path : `/${path}`;
  return p === '/' ? `${SITE_URL}/` : `${SITE_URL}${p.replace(/\/+$/, '')}`;
};
export const EMAIL = site.emails.careers;
export const EMAIL_HREF = `mailto:${EMAIL}`;
export const AREA_SERVED = site.areaServed;
export const STATUS_LINE = site.statusLine;
export const SIGNOFF = site.signoff;
export const DPDP = site.dpdp;
export const copyright = (year = new Date().getFullYear()) =>
  site.footer.copyright.replace('{year}', String(year));
