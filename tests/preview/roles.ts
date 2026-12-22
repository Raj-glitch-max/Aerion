import { readdirSync, readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// The preview build holds every role file: the published ones and the drafts.
const DIR = 'content/careers/roles';

export interface Role {
  slug: string;
  /** its front matter, as written */
  front: Record<string, string>;
}
const read = (dir: string): Role[] =>
  readdirSync(dir)
    .filter((f) => /^[^_].*\.md$/.test(f))
    .map((f) => {
      const lines = (readFileSync(`${dir}/${f}`, 'utf8').split(/^---$/m)[1] ?? '').split('\n');
      const pairs = lines.flatMap((l) => {
        const m = /^(\w+): (.+)$/.exec(l);
        return m ? [[m[1] ?? '', m[2] ?? '']] : [];
      });
      return { slug: f.slice(0, -3), front: Object.fromEntries(pairs) as Record<string, string> };
    });
export const roles: Role[] = [...read(DIR), ...read(`${DIR}/_drafts`)];
export const ROLE = `/careers/${roles[0]?.slug ?? ''}`;
export const OPEN = '/careers/open-application';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
export async function expectNoViolations(page: Page, what: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations, `${what}\n${JSON.stringify(violations, null, 2)}`).toEqual([]);
}
