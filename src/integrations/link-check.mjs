// @ts-check
/**
 * Release 2 §2.5: after the build, every external link marked `data-linkcheck` (the source links
 * the copy relies on, such as Meta's rates page) is fetched once. A link that does not answer 200
 * is a warning, never a failure: the build must not depend on someone else's server. A redirect
 * is reported so the link can be updated before launch.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 8000;

/** @param {string} dir @returns {string[]} */
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') ? [p] : [];
  });

/** @param {string} html @returns {string[]} hrefs of `<a data-linkcheck>` tags */
export function checkedLinks(html) {
  return [...html.matchAll(/<a\b[^>]*\bdata-linkcheck\b[^>]*>/g)].flatMap((m) => {
    const href = /\bhref="(https?:\/\/[^"]+)"/.exec(m[0])?.[1];
    return href ? [href.replace(/&amp;/g, '&')] : [];
  });
}

/** @returns {import('astro').AstroIntegration} */
export default function linkCheckIntegration() {
  return {
    name: 'aerion-link-check',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const urls = [
          ...new Set(
            walk(fileURLToPath(dir)).flatMap((f) => checkedLinks(readFileSync(f, 'utf8'))),
          ),
        ];
        await Promise.all(
          urls.map(async (url) => {
            try {
              const res = await fetch(url, {
                redirect: 'follow',
                signal: AbortSignal.timeout(TIMEOUT_MS),
              });
              if (res.status !== 200)
                logger.warn(`${url} answered ${res.status}. Check the link before launch.`);
              else if (res.redirected) logger.info(`${url} redirects to ${res.url}`);
              else logger.info(`${url} answered 200`);
            } catch (e) {
              logger.warn(
                `${url} could not be fetched (${e instanceof Error ? e.message : e}). Check the link before launch.`,
              );
            }
          }),
        );
      },
    },
  };
}
