/**
 * MP §11 durations.spec: every visible interactive element (and its ::before/::after) changes
 * state within 300ms: transition duration + delay ≤ 300ms, animation duration ≤ 300ms, unless it
 * carries data-d-exempt (expected: none). --d-pill is 300ms.
 */
import { test, expect } from '@playwright/test';
import { PAGES, INTERACTIVE } from './helpers';

for (const path of PAGES) {
  test(`interactive state changes ≤ 300ms on ${path}`, async ({ page }) => {
    await page.goto(path);
    const bad = await page.evaluate((sel) => {
      const ms = (v: string) =>
        v.split(',').map((s) => (s.trim().endsWith('ms') ? parseFloat(s) : parseFloat(s) * 1000));
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>(sel)) {
        if (el.closest('[data-d-exempt]')) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(el, pseudo);
          if (pseudo && cs.content === 'none') continue;
          const props = cs.transitionProperty.split(',');
          const d = ms(cs.transitionDuration);
          const dl = ms(cs.transitionDelay);
          props.forEach((p, i) => {
            const dur = d[i % d.length] ?? 0;
            const del = dl[i % dl.length] ?? 0;
            if (dur > 0 && dur + del > 300)
              out.push(`${el.outerHTML.slice(0, 80)}${pseudo ?? ''} ${p.trim()} ${dur}+${del}ms`);
          });
          if (cs.animationName !== 'none') {
            const ad = ms(cs.animationDuration);
            if (ad.some((v) => v > 300))
              out.push(
                `${el.outerHTML.slice(0, 80)}${pseudo ?? ''} animation ${cs.animationDuration}`,
              );
          }
        }
      }
      return [...new Set(out)];
    }, INTERACTIVE);
    expect(bad).toEqual([]);
  });
}

test('--d-pill is 300ms', async ({ page }) => {
  await page.goto('/');
  const v = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--d-pill').trim(),
  );
  // the minifier may write .3s
  expect(v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000).toBe(300);
});
