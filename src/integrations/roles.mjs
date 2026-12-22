// @ts-check
/**
 * Release 2 §3.5: the Worker takes an application only for a role that is on the site. After the
 * build this reads the role pages that were written and puts their slugs and titles in
 * worker/src/roles.generated.ts, which wrangler bundles. The file is not in git. A preview build
 * leaves it alone: draft roles never reach the Worker.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../worker/src/roles.generated.ts', import.meta.url));

/** @param {Record<string, string>} roles slug to title */
export const source = (roles) => `/**
 * Written by src/integrations/roles.mjs after each build: the published roles, slug to title.
 */
export const ROLES: Readonly<Record<string, string>> = ${JSON.stringify(roles, null, 2)};
`;

/**
 * The slug and title a role page gives in its JobPosting; null for any other page.
 * @param {string} html
 * @returns {[string, string] | null}
 */
export function roleOf(html) {
  for (const [, json = ''] of html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  )) {
    const ld = JSON.parse(json);
    if (ld['@type'] === 'JobPosting') return [ld.identifier.value, ld.title];
  }
  return null;
}

/** @param {{ preview: boolean }} options @returns {import('astro').AstroIntegration} */
export default function rolesIntegration({ preview }) {
  return {
    name: 'aerion-roles',
    hooks: {
      // a fresh clone is type-checked before its first build
      'astro:config:setup': () => {
        if (!existsSync(FILE)) writeFileSync(FILE, source({}));
      },
      'astro:build:done': ({ dir, logger }) => {
        if (preview) return;
        const pages = join(fileURLToPath(dir), 'careers');
        const roles = readdirSync(pages)
          .filter((f) => f.endsWith('.html'))
          .flatMap((f) => {
            const role = roleOf(readFileSync(join(pages, f), 'utf8'));
            return role ? [role] : [];
          });
        writeFileSync(FILE, source(Object.fromEntries(roles)));
        logger.info(`${roles.length} published roles listed for the Worker`);
      },
    },
  };
}
