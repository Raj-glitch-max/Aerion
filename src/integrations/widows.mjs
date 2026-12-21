// @ts-check
/**
 * §20.1 item 2: no single-word last line in any heading. After the build, the last two words of
 * every h1–h3 are wrapped in `<span class="hw">`, which src/lib/ui/widows.ts keeps on one line
 * wherever it fits (a fixed nowrap ran long pairs into the next column). A pair whose first word
 * is a whole one-word element (the serif accent) is wrapped from that element's tag; any other
 * pair that starts inside a nested element is left alone. An explicit <br> ends the search (that
 * line break is the author's). Headings a script rewrites at run time are not covered. D-117.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @param {string} inner @returns {string} */
export function glue(inner) {
  const parts = inner.split(/(<[^>]+>)/);
  let seenWord = false;
  for (let i = parts.length - 1; i >= 0; i--) {
    const t = parts[i] ?? '';
    if (i % 2 === 1) {
      if (/^<br\b/i.test(t) && seenWord) return inner;
      continue;
    }
    for (let j = t.length - 1; j >= 0; j--) {
      if (!/\s/.test(t[j] ?? '')) {
        seenWord = true;
        continue;
      }
      if (!seenWord) continue;
      let k = j;
      while (k > 0 && /\s/.test(t[k - 1] ?? '')) k--;
      // the word before the space: its start in this text, or the start of this text
      const head = t.slice(0, k);
      const ws = head.search(/\S+$/);
      const earlier = parts
        .slice(0, i)
        .filter((_, x) => x % 2 === 0)
        .join('');
      if (ws < 0 && !/\S/.test(earlier)) return inner;
      // depth of the insertion point: open tags minus closed tags before this text
      let depth = 0;
      for (const p of parts.slice(0, i).filter((_, x) => x % 2 === 1)) {
        if (/^<\//.test(p)) depth--;
        else if (!/\/>$|^<(br|img|wbr|input|hr)\b/i.test(p)) depth++;
      }
      // the word before the space is a whole one-word element at the top level (the serif
      // accent in "<span class="sr">No</span> surprises."): wrap from its opening tag
      if (ws < 0 && depth === 0 && /^<\//.test(parts[i - 1] ?? '')) {
        let d = 0;
        let o = i - 1;
        for (; o >= 0; o -= 2) {
          const tag = parts[o] ?? '';
          if (/^<\//.test(tag)) d++;
          else if (!/\/>$|^<(br|img|wbr|input|hr)\b/i.test(tag)) d--;
          if (d === 0) break;
        }
        const word = parts
          .slice(o, i)
          .filter((_, x) => x % 2 === 1)
          .join('');
        const before = parts[o - 1] ?? '';
        const lead = parts
          .slice(0, o)
          .filter((_, x) => x % 2 === 0)
          .join('');
        if (
          o > 0 &&
          /\S/.test(lead) &&
          word.trim() &&
          !/\s/.test(word.trim()) &&
          (before === '' || /\s$/.test(before))
        ) {
          const all = [...parts.slice(0, o), '<span class="hw">', ...parts.slice(o)].join('');
          const m = /\s*$/.exec(all);
          const end = m ? m.index : all.length;
          return `${all.slice(0, end)}</span>${all.slice(end)}`;
        }
      }
      // any other pair that starts inside a nested element (or right after one) is left alone:
      // only a wrapping span, which widows.ts releases when the pair does not fit, is safe
      if (ws < 0 || depth !== 0) return inner;
      // wrap from the word before the space to the end of the content (before trailing space)
      const all = [
        ...parts.slice(0, i),
        `${head.slice(0, ws)}<span class="hw">${head.slice(ws)} ${t.slice(j + 1)}`,
        ...parts.slice(i + 1),
      ].join('');
      const m = /\s*$/.exec(all);
      const end = m ? m.index : all.length;
      return `${all.slice(0, end)}</span>${all.slice(end)}`;
    }
  }
  return inner;
}

/** @param {string} html @returns {string} */
export function widows(html) {
  return html.replace(/<(h[1-3])(\s[^>]*)?>([\s\S]*?)<\/\1>/g, (_, tag, attrs = '', inner) => {
    return `<${tag}${attrs}>${glue(inner)}</${tag}>`;
  });
}

/** @param {string} dir @returns {string[]} */
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') ? [p] : [];
  });

/** @returns {import('astro').AstroIntegration} */
export default function widowsIntegration() {
  return {
    name: 'aerion-widows',
    hooks: {
      'astro:build:done': ({ dir }) => {
        for (const f of walk(fileURLToPath(dir))) {
          const s = readFileSync(f, 'utf8');
          const out = widows(s);
          if (out !== s) writeFileSync(f, out);
        }
      },
    },
  };
}
