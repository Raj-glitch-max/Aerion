/**
 * Site facts from content/site.json (spec §2.2, AERION_FINAL_ANSWERS.md §1): the one public email
 * address, the areas-served wording, the status line, the sign-off and the sourced constants. No
 * other file holds an address. There is no phone or WhatsApp number (FA §1.2).
 */
import site from '../../content/site.json' with { type: 'json' };

export const SITE = site;
export const EMAIL = site.email;
export const EMAIL_HREF = `mailto:${site.email}`;
export const AREA_SERVED = site.areaServed;
export const STATUS_LINE = site.statusLine;
export const SIGNOFF = site.signoff;
export const META_RATE = site.metaRate;
export const DPDP = site.dpdp;
export const copyright = (year = new Date().getFullYear()) =>
  site.footer.copyright.replace('{year}', String(year));
