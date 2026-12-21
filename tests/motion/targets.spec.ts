/**
 * MP §11 targets.spec (Fitts): every visible interactive element has an effective hit box of at
 * least 44×44 (its rect grown by the negative insets of an absolutely positioned ::before or
 * ::after). Exempt: inline links inside a paragraph (data-inline, or an <a> whose parent is a
 * <p>/<li> text run), and the skip link while unfocused.
 */
import { test, expect } from '@playwright/test';
import { PAGES, INTERACTIVE, scrollThrough } from './helpers';

for (const path of PAGES) {
  test(`targets are at least 44×44 on ${path}`, async ({ page }) => {
    await page.goto(path);
    await scrollThrough(page, 2500); // measure settled targets, not reveal start states (the CTA reveal waits 1s)
    const bad = await page.evaluate((sel) => {
      const out: string[] = [];
      const grow = (el: Element, pseudo: '::before' | '::after') => {
        const cs = getComputedStyle(el, pseudo);
        if (cs.content === 'none' || cs.position !== 'absolute') return { x: 0, y: 0 };
        const n = (v: string) => Math.max(0, -parseFloat(v) || 0);
        return { x: n(cs.left) + n(cs.right), y: n(cs.top) + n(cs.bottom) };
      };
      for (const el of document.querySelectorAll<HTMLElement>(sel)) {
        if (el.closest('[data-inline], .skip, [hidden], [inert], .visually-hidden')) continue;
        if (el.matches('label') && el.querySelector('input, select, textarea')) continue;
        if (el.matches('label:has(+ input), label[for]')) continue; // the field is the target
        if (el.matches('input[type=hidden]') || el.closest('[aria-hidden="true"]')) continue;
        // a checkbox or radio inside its label: the whole label row is the target
        const lab = el.matches('input') ? el.closest('label') : null;
        if (lab) {
          const lr = lab.getBoundingClientRect();
          if (lr.width >= 44 && lr.height >= 44) continue;
        }
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        // inline links inside running text are exempt (MP §4.2)
        if (
          el.tagName === 'A' &&
          cs.display === 'inline' &&
          el.closest('p, li, dd, figcaption')?.textContent?.trim() !== el.textContent?.trim()
        )
          continue;
        const a = grow(el, '::before');
        const b = grow(el, '::after');
        const w = r.width + Math.max(a.x, b.x);
        const h = r.height + Math.max(a.y, b.y);
        if (w < 43.5 || h < 43.5)
          out.push(`${Math.round(w)}×${Math.round(h)} ${el.outerHTML.slice(0, 90)}`);
      }
      return [...new Set(out)];
    }, INTERACTIVE);
    expect(bad).toEqual([]);
  });
}
