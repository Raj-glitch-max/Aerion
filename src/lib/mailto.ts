/**
 * §17.3 mailto links: always to the one address in content/site.json. Subject and body are
 * URL-encoded with encodeURIComponent (spaces as %20, which every mail client reads).
 */
import { EMAIL } from './site';

export const mailto = (o: { subject?: string; body?: string } = {}): string => {
  const q = [
    o.subject ? `subject=${encodeURIComponent(o.subject)}` : '',
    o.body ? `body=${encodeURIComponent(o.body)}` : '',
  ].filter(Boolean);
  return `mailto:${EMAIL}${q.length ? `?${q.join('&')}` : ''}`;
};
