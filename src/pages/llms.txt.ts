/**
 * §18 /llms.txt: a short plain summary for AI search: services, area and contact routes. No
 * prices: every project is scoped in a written proposal. Contact is the form and the email only.
 */
import type { APIRoute } from 'astro';
import { SITE_URL } from '../data/seo';
import { AREA_SERVED, EMAIL, STATUS_LINE } from '../lib/site';

export const GET: APIRoute = () => {
  const body = `# AERION

> A founder-run studio serving businesses across India, remotely. We build websites, set up Google Business Profiles and automate WhatsApp bookings and reminders for clinics, coaching institutes and local businesses. Every project starts with a free audit and a written proposal with the scope, the timeline and the fees.

## Services
- Websites for clinics, coaching institutes and local businesses
- Google Business Profile setup and fixes
- WhatsApp booking assistant: answers questions, books appointments, sends reminders and review requests, hands over to staff
- Ongoing support after launch, agreed in the proposal

## Area
${AREA_SERVED}

## Contact
- Free audit (Google profile, website, WhatsApp; report by email within 24 hours): ${SITE_URL}/free-audit
- Contact form: ${SITE_URL}/contact
- Email: ${EMAIL}

${STATUS_LINE}

## Pages
- [Clinics](${SITE_URL}/clinics)
- [Coaching institutes](${SITE_URL}/coaching-institutes)
- [WhatsApp automation](${SITE_URL}/whatsapp-automation)
- [Work (concept builds)](${SITE_URL}/work)
- [About](${SITE_URL}/about)
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
