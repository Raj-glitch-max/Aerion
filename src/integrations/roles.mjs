// @ts-check
/**
 * Release 2 §3.5: the Worker takes an application only for a role that is on the site. After the
 * build this reads the role pages that were written and puts their slugs, their titles and what
 * their forms ask for (so the form and the Worker cannot differ) in
 * worker/src/roles.generated.ts, which wrangler bundles. The file is not in git. A preview build
 * leaves it alone: draft roles never reach the Worker.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../worker/src/roles.generated.ts', import.meta.url));

/** @typedef {{ title: string, asks: ('student' | 'unpaid')[] }} Role */
/** @param {Record<string, Role>} roles by slug */
export const source = (roles) => `import type { Roles } from './careers';

/**
 * Written by src/integrations/roles.mjs after each build: the published roles by slug.
 */
export const ROLES: Roles = ${JSON.stringify(roles, null, 2)};
`;

/**
 * A role page's slug and title from its JobPosting, and what its form asks for; null for any
 * other page.
 * @param {string} html
 * @returns {[string, Role] | null}
 */
export function roleOf(html) {
  for (const [, json = ''] of html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  )) {
    const ld = JSON.parse(json);
    if (ld['@type'] !== 'JobPosting') continue;
    /** @type {Role['asks']} */
    const asks = [];
    if (/ name="college"/.test(html)) asks.push('student');
    if (/ name="unpaid"/.test(html)) asks.push('unpaid');
    return [ld.identifier.value, { title: ld.title, asks }];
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
