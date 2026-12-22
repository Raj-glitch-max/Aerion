/**
 * Release 2 §5.1: the site's two addresses, from content/site.json → emails, and nowhere else.
 * - careersEmail: always set; the careers pages show it.
 * - contactEmail: the general business address, or null while it is empty. While it is null no
 *   page shows a general email: "Email us" becomes "Contact us" and links to /contact.
 * - legalEmail: the data-rights address on the legal pages, so there is always one that works.
 */
import site from '../../content/site.json' with { type: 'json' };

const { emails } = site;

export const careersEmail = emails.careers.trim();
export const contactEmail: string | null = emails.contact.trim() || null;
export const legalEmail = contactEmail ?? careersEmail;

/** `mailto:` link, the subject URL-encoded */
export const mailtoHref = (address: string, subject?: string): string =>
  `mailto:${address}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
