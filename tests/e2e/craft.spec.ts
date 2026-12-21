/**
 * §20.1 craft audit, the items a script can decide (the rest are judged on the screenshots in
 * docs/shots/phase-14). Reduced motion keeps the layout deterministic. Desktop project:
 * 1440, 1024 and 768; mobile project: 390. Every page in tests/motion/helpers PAGES.
 *
 *  2  no single-word last line in a heading          3  animated numbers use tabular figures
 *  4  rupee amounts use Indian grouping              5  at most three --signal motifs in view
 *  7  shadow only on device mocks; touch radius 10   13 Instrument Serif: headings only, once,
 *  14 Devanagari: no negative tracking, no italic       never on digits
 *  §20.3 no horizontal scroll at 360px on any page
 */
import { test, expect, type Page } from '@playwright/test';
import { PAGES } from '../motion/helpers';

test.use({ reducedMotion: 'reduce' });

const widths = (isMobile: boolean) => (isMobile ? [390] : [1440, 1024, 768]);

/** Headings whose last line holds a single word (item 2). */
const orphans = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const heads = [...document.querySelectorAll<HTMLElement>('h1, h2, h3, .d1, .h2')].filter(
      (h) => h.offsetParent !== null && !h.closest('[aria-hidden="true"], [hidden]'),
    );
    for (const h of new Set(heads)) {
      const words: { top: number; bottom: number; w: number; text: string }[] = [];
      const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n.textContent ?? '';
        const re = /\S+/g;
        for (let m = re.exec(t); m; m = re.exec(t)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const rect = r.getClientRects()[0];
          if (rect && rect.width > 0)
            words.push({ top: rect.top, bottom: rect.bottom, w: rect.width, text: m[0] });
        }
      }
      // words share a line when their vertical centres fall inside each other's boxes (a serif
      // word sits a few px off the sans baseline)
      const lines: { top: number; bottom: number; n: number; last: string }[] = [];
      for (const w of words) {
        const c = (w.top + w.bottom) / 2;
        const l = lines.find((x) => c > x.top && c < x.bottom);
        if (l) {
          l.n++;
          l.last = w.text;
        } else lines.push({ top: w.top, bottom: w.bottom, n: 1, last: w.text });
      }
      lines.sort((a, b) => a.top - b.top);
      const last = lines[lines.length - 1];
      // a two-word heading too wide for one line has no better break, nor has a heading whose
      // last pair is wider than its box (widows.ts left .hw without .on) (D-117)
      if (h.querySelector('.hw:not(.on)')) continue;
      const [a, b] = words.slice(-2);
      const space = parseFloat(getComputedStyle(h).fontSize) * 0.3;
      if (a && b && a.w + b.w + space > h.clientWidth) continue;
      if (
        words.length > 2 &&
        lines.length > 1 &&
        last &&
        last.n === 1 &&
        !/^[.,!?…]$/.test(last.last)
      )
        out.push(`"${h.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60)}" → "${last.last}"`);
    }
    return out;
  });

for (const path of PAGES) {
  test.describe(path, () => {
    test('headings: no single-word last line (§20.1.2)', async ({ page, isMobile }) => {
      const bad: string[] = [];
      for (const w of widths(isMobile)) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        for (const o of await orphans(page)) bad.push(`${w}: ${o}`);
      }
      expect(bad).toEqual([]);
    });

    test('numbers, rupees, serif, Devanagari, shadows, radius (§20.1.3, 4, 7, 13, 14)', async ({
      page,
    }) => {
      await page.goto(path);
      const r = await page.evaluate(() => {
        const out: string[] = [];
        const visible = (e: Element) =>
          (e as HTMLElement).offsetParent !== null || getComputedStyle(e).position === 'fixed';
        // 3: every number that is tweened keeps its width
        for (const e of document.querySelectorAll(
          '[data-counter], [data-total], [data-advance], [data-total-bar], [data-base], [data-gst], [data-line]',
        ))
          if (!/tabular-nums/.test(getComputedStyle(e).fontVariantNumeric))
            out.push(`3 not tabular: ${e.outerHTML.slice(0, 80)}`);
        // 4: no western grouping (100,000 / 1,000,000)
        const text = document.body.innerText;
        for (const m of text.matchAll(
          /(?<![\d,])\d{1,3}(?:,\d{3}){2,}(?![\d,])|(?<![\d,])\d{3},\d{3}(?![\d,])/g,
        ))
          out.push(`4 western grouping: ${m[0]}`);
        // 13: Instrument Serif only inside headings, at most once each, never on digits
        const serifs = [...document.querySelectorAll<HTMLElement>('body *')].filter(
          (e) =>
            visible(e) &&
            /Instrument Serif/i.test(getComputedStyle(e).fontFamily) &&
            !/Instrument Serif/i.test(getComputedStyle(e.parentElement ?? e).fontFamily),
        );
        const perHead = new Map<Element, number>();
        for (const e of serifs) {
          const head = e.closest('h1, h2, h3, h4, .d1, .h2, .h3, [data-split]');
          if (!head) out.push(`13 serif outside a heading: ${e.outerHTML.slice(0, 80)}`);
          else perHead.set(head, (perHead.get(head) ?? 0) + 1);
          if (/\d/.test(e.textContent ?? '')) out.push(`13 serif digits: ${e.textContent}`);
          if (e.closest('button, label, .btn')) out.push(`13 serif in a control: ${e.textContent}`);
        }
        for (const [h, n] of perHead)
          if (n > 1) out.push(`13 serif ${n}× in "${h.textContent?.trim().slice(0, 50)}"`);
        // 14: Devanagari keeps zero or positive tracking and is never slanted
        for (const e of document.querySelectorAll<HTMLElement>(':lang(mr), :lang(hi)')) {
          if (!visible(e) || !/[\u0900-\u097F]/.test(e.textContent ?? '')) continue;
          const cs = getComputedStyle(e);
          if (cs.letterSpacing !== 'normal' && parseFloat(cs.letterSpacing) < 0)
            out.push(`14 negative tracking ${cs.letterSpacing}: ${e.textContent?.slice(0, 30)}`);
          if (cs.fontStyle !== 'normal')
            out.push(`14 ${cs.fontStyle}: ${e.textContent?.slice(0, 30)}`);
        }
        // 7: the one shadow belongs to device mocks; touchables have the one radius
        for (const e of document.querySelectorAll<HTMLElement>('body *')) {
          if (!visible(e)) continue;
          const cs = getComputedStyle(e);
          // a zero-offset, zero-blur spread ring is a border, not a shadow (selected radio cards)
          const ring = /^(rgba?\([^)]*\)\s+)?0px 0px 0px \d+px( inset)?$/.test(cs.boxShadow.trim());
          // the report mock is a document mockup and carries the device shadow in the design
          if (
            cs.boxShadow !== 'none' &&
            !ring &&
            !e.closest('.ph, .br, .phone, [data-device], .cs-frame, .ba-site, .mk, .rm')
          )
            out.push(
              `7 shadow: ${e.tagName}.${e.className.toString().slice(0, 40)} ${cs.boxShadow.slice(0, 40)}`,
            );
        }
        for (const e of document.querySelectorAll<HTMLElement>(
          'main .btn, main input:not([type=checkbox]):not([type=radio]):not([type=range]), main select, main textarea, main .chip',
        )) {
          if (!visible(e) || e.closest('.ph, .br, .cs-frame, .ba-site, [aria-hidden="true"]'))
            continue;
          const rad = getComputedStyle(e).borderTopLeftRadius;
          if (rad !== '10px') out.push(`7 radius ${rad}: ${e.outerHTML.slice(0, 70)}`);
        }
        return out;
      });
      expect(r).toEqual([]);
    });

    test('at most three --signal motifs in any viewport (§20.1.5)', async ({ page }) => {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const worst = await page.evaluate(async () => {
        const SIG = 'rgb(255, 90, 31)';
        const own = (e: Element) => {
          const cs = getComputedStyle(e);
          const pc = e.parentElement ? getComputedStyle(e.parentElement) : null;
          const textSig =
            cs.color === SIG && pc?.color !== SIG && (e.textContent ?? '').trim().length > 0;
          return (
            textSig ||
            cs.backgroundColor === SIG ||
            [cs.borderTopColor, cs.borderBottomColor, cs.borderLeftColor].some(
              (c, i) =>
                c === SIG &&
                parseFloat(
                  [cs.borderTopWidth, cs.borderBottomWidth, cs.borderLeftWidth][i] ?? '0',
                ) > 0,
            ) ||
            (e instanceof SVGElement && (cs.fill === SIG || cs.stroke === SIG))
          );
        };
        let max = { n: 0, at: 0, what: [] as string[] };
        const H = innerHeight;
        for (let y = 0; y <= document.documentElement.scrollHeight - H; y += 100) {
          scrollTo(0, y);
          const motifs = new Set<Element | string>();
          for (const e of document.querySelectorAll('body *')) {
            if (!own(e)) continue;
            const r = e.getBoundingClientRect();
            if (
              r.width === 0 ||
              r.bottom <= 0 ||
              r.top >= H ||
              r.right <= 0 ||
              r.left >= innerWidth
            )
              continue;
            const cs = getComputedStyle(e);
            if (
              cs.visibility === 'hidden' ||
              e.closest('[hidden], [aria-hidden="true"]:not(svg), .visually-hidden')
            )
              continue;
            // A beacon cluster counts once (§20.1.5); so does any repeated marker set inside one
            // structure: the step keys of a list, a column of ticks, a figure's pins (D-116)
            let top: Element = e;
            while (top.parentElement && own(top.parentElement)) top = top.parentElement;
            const m = top.closest('svg, button, a, .btn, [data-hero-host], .tag') ?? top;
            const set = m.closest('table, ul, ol, figure, [data-story-list], [data-story-track]');
            const cls = (m.closest('[class]') ?? m).getAttribute('class') ?? m.tagName;
            motifs.add(
              set && m !== set ? `${cls}@${[...document.querySelectorAll('*')].indexOf(set)}` : m,
            );
          }
          if (motifs.size > max.n)
            max = {
              n: motifs.size,
              at: y,
              what: [...motifs].map((m) =>
                typeof m === 'string'
                  ? m
                  : `${m.tagName}.${(m.getAttribute('class') ?? '').slice(0, 24)} "${(m.textContent ?? '').trim().slice(0, 20)}"`,
              ),
            };
        }
        return max;
      });
      expect(worst.n, JSON.stringify(worst)).toBeLessThanOrEqual(3);
    });
  });
}

test('no horizontal scroll at 360px on any page (§20.3)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'one pass');
  await page.setViewportSize({ width: 360, height: 780 });
  const bad: string[] = [];
  for (const path of PAGES) {
    await page.goto(path);
    const o = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (o > 0) bad.push(`${path}: ${o}px`);
  }
  expect(bad).toEqual([]);
});
