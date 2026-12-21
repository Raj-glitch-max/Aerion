/**
 * §18 /llms.txt: a short plain summary for AI search: services, prices, area and contact routes.
 * Prices come from content/pricing.json; placeholders stay as they are (§19).
 */
import type { APIRoute } from 'astro';
import pricing from '@content/pricing.json' with { type: 'json' };
import { CONTACT } from '../data/site';
import { SITE_URL } from '../data/seo';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const GET: APIRoute = () => {
  const plans = pricing.NAMES.other
    .map((n, i) => `- ${n}: ${inr(pricing.BASE[i] ?? 0)}, one-time`)
    .join('\n');
  const body = `# AERION

> A two-engineer studio in Pune, India. We build websites, set up Google Business Profiles and automate WhatsApp bookings and reminders for clinics, coaching institutes and local businesses. Fixed prices, written scope, live in 7 days.

## Services
- Websites for clinics, coaching institutes and local businesses
- Google Business Profile setup and fixes
- WhatsApp booking assistant: answers questions, books appointments, sends reminders and review requests, hands over to staff
- Care plans: monthly updates and support after launch

## Packages (prices in INR)
${plans}
- WhatsApp automation on its own: setup from ₹14,999 [confirm]; Meta message charges at cost

## Area
Pune and Pimpri-Chinchwad in person; the rest of Maharashtra online.

## Contact
- Free audit (Google profile, website, WhatsApp; report on WhatsApp within 24 hours): ${SITE_URL}/free-audit
- WhatsApp: ${CONTACT.waHref}
- Email: ${CONTACT.emailLabel}
- Book a 15-minute call: ${SITE_URL}/contact#book
- Hours: ${CONTACT.hours}

## Pages
- [Pricing](${SITE_URL}/pricing)
- [Clinics](${SITE_URL}/clinics)
- [Coaching institutes](${SITE_URL}/coaching-institutes)
- [WhatsApp automation](${SITE_URL}/whatsapp-automation)
- [Work (concept builds)](${SITE_URL}/work)
- [About](${SITE_URL}/about)
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
