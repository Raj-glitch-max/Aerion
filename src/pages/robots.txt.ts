/**
 * §18 and Release 2 §4.4: every crawler is welcome, AI crawlers included. The sitemap address
 * comes from SITE_URL, so a new domain needs no edit here.
 */
import type { APIRoute } from 'astro';
import { SITE_URL } from '../lib/site';

export const GET: APIRoute = () =>
  new Response(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /dev/',
      'Disallow: /api/',
      '',
      `Sitemap: ${SITE_URL}/sitemap-index.xml`,
      '',
    ].join('\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
