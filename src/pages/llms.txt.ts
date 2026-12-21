/**
 * §18 /llms.txt: a short plain summary for AI search: services, prices, area and contact routes.
 * Prices come from content/pricing.json; contact is the form and the email only (FA §1.2).
 */
import type { APIRoute } from 'astro';
import pricing from '@content/pricing.json' with { type: 'json' };
import { SITE_URL } from '../data/seo';
import { AREA_SERVED, EMAIL, STATUS_LINE } from '../lib/site';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const GET: APIRoute = () => {
  const plans = pricing.NAMES.other
    .map((n, i) => `- ${n}: ${inr(pricing.BASE[i] ?? 0)}, one-time`)
    .join('\n');
  const body = `# AERION

> A founder-run studio serving businesses across India, remotely. We build websites, set up Google Business Profiles and automate WhatsApp bookings and reminders for clinics, coaching institutes and local businesses. Fixed prices, written scope, live in 7 days.

## Services
- Websites for clinics, coaching institutes and local businesses
- Google Business Profile setup and fixes
- WhatsApp booking assistant: answers questions, books appointments, sends reminders and review requests, hands over to staff
- Care plans: monthly updates and support after launch

## Packages (prices in INR)
${plans}
- WhatsApp automation on its own: setup from ₹14,999; Meta message charges extra

## Area
${AREA_SERVED}

## Contact
- Free audit (Google profile, website, WhatsApp; report by email within 24 hours): ${SITE_URL}/free-audit
- Contact form: ${SITE_URL}/contact
- Email: ${EMAIL}

${STATUS_LINE}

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
