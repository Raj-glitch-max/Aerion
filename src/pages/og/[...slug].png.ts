/**
 * Release 2 §4.2: /og/<slug>.png, one share image per page (src/data/share.ts) and /og/default.png
 * for the legal pages and the 404, and one per published role. Rendered once at build time.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { publishedRoles, roleShare } from '../../data/roles';
import { SHARES, type Share } from '../../data/share';
import { renderShare } from '../../lib/og/render';

export const getStaticPaths = (async () =>
  [...SHARES, ...(await publishedRoles()).map(roleShare)].map((share) => ({
    params: { slug: share.slug },
    props: { share },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(await renderShare((props as { share: Share }).share), {
    headers: { 'Content-Type': 'image/png' },
  });
