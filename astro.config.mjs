// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import widows from './src/integrations/widows.mjs';
import linkCheck from './src/integrations/link-check.mjs';
import roles from './src/integrations/roles.mjs';
import deployConfig from './src/integrations/deploy-config.mjs';

import site from './content/site.json' with { type: 'json' };

// Release 2 §4.1: the same rule as src/lib/site.ts. PUBLIC_SITE_URL from the shell or a .env file
// (read the way Vite reads it), otherwise content/site.json → url, without a trailing slash.
const env = loadEnv(process.env['NODE_ENV'] ?? 'production', process.cwd(), 'PUBLIC_');
const SITE = (env['PUBLIC_SITE_URL'] || site.url).trim().replace(/\/+$/, '');
// Release 2 §3.2: `npm run build:preview` adds the draft roles, for a look at them and for the tests
const PREVIEW = env['PUBLIC_CAREERS_PREVIEW'] === '1';
// noindex pages never enter the sitemap (§18)
const EXCLUDE = /\/(dev\/|404|careers\/applied)/;

// §2.1: static output for every page; the adapter targets Cloudflare.
// Server code lives only in the form Worker (worker/).
export default defineConfig({
  site: SITE,
  output: 'static',
  // drafts stay out of dist/ and out of the cache the real build reads
  ...(PREVIEW ? { outDir: './dist-preview', cacheDir: './node_modules/.astro-preview' } : {}),
  // MP §3.3: hover or focus fetches the next page's HTML (no prerender speculation)
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  integrations: [
    sitemap({ filter: (page) => !EXCLUDE.test(page) }),
    widows(),
    roles({ preview: PREVIEW }),
    linkCheck(),
    deployConfig(),
  ],
  // Images are optimised at build time (no Cloudflare Images binding); prerendering runs in Node.
  adapter: cloudflare({ imageService: 'compile', prerenderEnvironment: 'node' }),
  trailingSlash: 'never',
  build: {
    format: 'file',
    // §16.2: inline critical CSS for above-the-fold.
    inlineStylesheets: 'auto',
  },
  compressHTML: true,
  // role pages (content/careers/roles) use straight quotes like the rest of the site
  markdown: { smartypants: false },
  devToolbar: { enabled: false },
});
