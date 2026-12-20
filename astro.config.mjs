// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// §2.1: static output for every page; the adapter targets Cloudflare.
// Server code lives only in the form Worker (worker/, Phase 11).
export default defineConfig({
  output: 'static',
  // Images are optimised at build time (no Cloudflare Images binding); prerendering runs in Node.
  adapter: cloudflare({ imageService: 'compile', prerenderEnvironment: 'node' }),
  trailingSlash: 'never',
  build: {
    format: 'file',
    // §16.2: inline critical CSS for above-the-fold.
    inlineStylesheets: 'auto',
  },
  compressHTML: true,
  devToolbar: { enabled: false },
});
