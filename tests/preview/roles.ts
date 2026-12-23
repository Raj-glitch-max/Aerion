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
        return m ? [[m[1] ?? '', (m[2] ?? '').replace(/^"(.*)"$/, '$1')]] : [];
      });
      return { slug: f.slice(0, -3), front: Object.fromEntries(pairs) as Record<string, string> };
    });
export const roles: Role[] = [...read(DIR), ...read(`${DIR}/_drafts`)];
/** an unpaid internship: its form asks for more than the one of the open application */
export const INTERN = `/careers/${
  roles.find(
    (r) => r.front['type'] === 'Internship' && /^Unpaid/.test(r.front['compensation'] ?? ''),
  )?.slug ?? ''
}`;
export const OPEN = '/careers/open-application';

/** True once nothing on screen is fading in: axe would judge colours that last for a moment. */
const settled = () =>
  [...document.querySelectorAll('[data-reveal]')].every((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    const opacity = Number(getComputedStyle(el).opacity);
    const due = bottom > 0 && top < innerHeight * 0.8; // every reveal has started by this line
    return opacity === 1 || (opacity === 0 && !due);
  });

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
export async function expectNoViolations(page: Page, what: string): Promise<void> {
  await page.waitForFunction(settled);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations, `${what}\n${JSON.stringify(violations, null, 2)}`).toEqual([]);
}
