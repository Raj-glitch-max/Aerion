import { test, expect } from '@playwright/test';
import { builtPages, readBuilt, routeOf } from './built';

// Release 2 §2.7: plain copy. The text of `main` and `footer` on every built page carries no hype
// word, no em dash and no double space. The nav label "Solutions" and the sign-off are exempt.
// Titles and meta tags are scanned for hype words only (their "Page — AERION" pattern stays).

const HYPE =
  /\b(seamless(ly)?|leverag(e|es|ed|ing)|unlock(s|ed|ing)?|elevat(e|es|ed|ing)|empower(s|ed|ing)?|cutting-edge|state-of-the-art|game-changers?|revolutioni[sz](e|es|ed|ing)|supercharg(e|es|ed|ing)|tailored|bespoke|holistic|robust|streamlin(e|es|ed|ing)|next level|in today's digital world|journeys?)\b/i;

const around = (s: string, i: number) => s.slice(Math.max(0, i - 40), i + 40).replace(/\s+/g, ' ');

test.beforeEach(() => test.skip(test.info().project.name !== 'desktop', 'built files: once'));

test('main and footer copy: no hype words, em dashes or double spaces', async ({ page }) => {
  const found: string[] = [];
  for (const file of builtPages()) {
    const html = readBuilt(file).replace(/<script[\s\S]*?<\/script>/g, '');
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const { blocks, meta } = await page.evaluate(() => {
      for (const el of document.querySelectorAll('[data-signoff]')) el.remove();
      // text per element, so a double space is one an author typed, not two blocks side by side
      const blocks: string[] = [];
      for (const root of document.querySelectorAll('main, footer')) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n.textContent ?? '';
          if (t.trim()) blocks.push(t.trim().replace(/\s*\n\s*/g, ' '));
        }
      }
      const meta = [
        document.title,
        ...[...document.querySelectorAll('meta[content]')].map((m) => m.getAttribute('content') ?? ''),
      ];
      return { blocks, meta };
    });
    const route = routeOf(file);
    const whole = blocks.join(' ');
    const hype = HYPE.exec(whole);
    if (hype) found.push(`${route}: hype "${hype[0]}" in "${around(whole, hype.index)}"`);
    const dash = whole.indexOf('—');
    if (dash >= 0) found.push(`${route}: em dash in "${around(whole, dash)}"`);
    for (const b of blocks) {
      const d = b.search(/\S {2}\S/);
      if (d >= 0) found.push(`${route}: double space in "${around(b, d)}"`);
    }
    for (const m of meta) {
      const h = HYPE.exec(m);
      if (h) found.push(`${route}: hype "${h[0]}" in meta "${m}"`);
    }
  }
  expect(found).toEqual([]);
});
