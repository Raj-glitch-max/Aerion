/**
 * Release 2 §4.3: the web manifest. The colours come from tokens.css; the icons are the ones
 * scripts/icons.mjs writes.
 */
import type { APIRoute } from 'astro';
import { token } from '../lib/tokens';

export const GET: APIRoute = () =>
  new Response(
    `${JSON.stringify(
      {
        name: 'AERION',
        short_name: 'AERION',
        start_url: '/',
        display: 'browser',
        theme_color: token('paper'),
        background_color: token('paper'),
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      null,
      2,
    )}\n`,
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
