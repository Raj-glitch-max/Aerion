// @ts-check
/**
 * The Cloudflare adapter leaves `.wrangler/deploy/config.json` behind. A bare `wrangler deploy`
 * follows it to settings the build made up: another Worker name, no API and, after
 * `npm run build:preview`, the draft roles. This site deploys with worker/wrangler.jsonc only, so
 * the file is removed.
 */
import { rm } from 'node:fs/promises';

/** @returns {import('astro').AstroIntegration} */
export default function deployConfigIntegration() {
  /** @type {URL | undefined} */
  let file;
  return {
    name: 'aerion:deploy-config',
    hooks: {
      'astro:config:done': ({ config }) => {
        file = new URL('.wrangler/deploy/config.json', config.root);
      },
      'astro:build:done': async () => {
        if (file) await rm(file, { force: true });
      },
    },
  };
}
