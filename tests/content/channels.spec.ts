import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import site from '../../content/site.json' with { type: 'json' };

// AERION_FINAL_ANSWERS.md §8 and spec §20.3: no placeholders, and contact by form and email only.
// Runs over the built output (dist/client) and the content files. Static: once, on desktop.
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'static output: run once');
});

const DIST = 'dist/client';
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const files = () => walk(DIST).filter((f) => /\.(html|js|css|txt|xml|webmanifest|json)$/.test(f));
const pages = () => walk(DIST).filter((f) => f.endsWith('.html') && !f.includes('/dev/'));
const devPages = () => walk(DIST).filter((f) => f.endsWith('.html') && f.includes('/dev/'));
// places are checked in any case (a "PUNE" coordinate line once slipped through)
const PLACES = /\b(Pune|Kothrud|Maharashtra|Baner|Karve Nagar|PCMC|Pimpri|Hadapsar|Magarpatta|Kharadi)\b/i;

// words that must never render (FA §8); "Pune" etc. are checked case-sensitively as words
const BANNED = /\b(Pune|Kothrud|Maharashtra|Baner|Karve Nagar|PCMC|Pimpri|Hadapsar|Magarpatta|Kharadi|Pvt|LLP|Lorem|TBD|XXXX|Founder A|Founder B)\b/;
const BRACKET = /\[[^\]\n]{1,80}\]/;
// FA §4 / CLAUDE.md: WhatsApp and calls are never a way to reach AERION (the product and the
// clients' chat mockups say "Book on WhatsApp" etc., which name the client, not "us")
const CHANNEL_COPY =
  /\b((send|message|text|ping|write|reach|contact|tell)( it| this)?( to)? us (on|via|over|through) WhatsApp|WhatsApp us|chat (with us )?on WhatsApp|call us|book a (\d+-min )?call)\b/i;

test('contact channels: no wa.me, tel: or +91 anywhere in the build; every mailto is the one address', () => {
  const bad: string[] = [];
  for (const f of files()) {
    const s = readFileSync(f, 'utf8');
    for (const re of [/wa\.me/, /\btel:/, /\+91/, /api\.whatsapp\.com/, /cal\.com/i])
      if (re.test(s)) bad.push(`${f}: ${re}`);
    // a script builds its mailto from the bundled address (`mailto:${email}`): only literals are checked
    for (const m of s.matchAll(/mailto:([^"'?\s<>)`$]+)/g))
      if (decodeURIComponent(m[1] ?? '') !== site.email) bad.push(`${f}: mailto:${m[1]}`);
  }
  expect(bad).toEqual([]);
});

test('no placeholders or removed places in any built page (visible text and attributes)', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  const bad: string[] = [];
  for (const f of pages()) {
    const html = readFileSync(f, 'utf8');
    await page.setContent(html.replace(/<script[\s\S]*?<\/script>/g, ''), { waitUntil: 'domcontentloaded' });
    const text = await page.evaluate(() => {
      const attrs = [...document.querySelectorAll('[alt],[title],[aria-label],[placeholder],meta[content]')]
        .flatMap((e) => ['alt', 'title', 'aria-label', 'placeholder', 'content'].map((a) => e.getAttribute(a) ?? ''));
      return `${document.body.textContent ?? ''}\n${attrs.join('\n')}\n${document.title}`;
    });
    for (const line of text.split('\n')) {
      const m = line.match(BRACKET) ?? line.match(BANNED) ?? line.match(PLACES) ?? line.match(CHANNEL_COPY);
      if (m) bad.push(`${f.replace(DIST, '')}: ${m[0]}  «${line.trim().slice(0, 90)}»`);
    }
  }
  await page.close();
  expect([...new Set(bad)]).toEqual([]);
});

// the /dev pages ship (noindex) and show placeholder states on purpose, but never a place or
// a Pvt/LLP name (FA §2)
test('no places or company forms on the /dev pages either', () => {
  const bad = devPages().filter((f) => PLACES.test(readFileSync(f, 'utf8')) || /\b(Pvt|LLP)\b/.test(readFileSync(f, 'utf8')));
  expect(bad).toEqual([]);
});

test('no placeholders in content strings that scripts render (bot demos, data)', () => {
  const bad: string[] = [];
  const visit = (v: unknown, path: string) => {
    // "[fn] (a) => …" strings are function templates (src/lib/content.ts), not copy
    if (typeof v === 'string' && !v.startsWith('[fn]')) {
      const m = v.match(BRACKET) ?? v.match(BANNED) ?? v.match(CHANNEL_COPY);
      if (m) bad.push(`${path}: ${m[0]}`);
    } else if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${path}[${i}]`));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) visit(x, `${path}.${k}`);
  };
  for (const f of readdirSync('content').filter((f) => f.endsWith('.json')))
    visit(JSON.parse(readFileSync(join('content', f), 'utf8')), f);
  expect(bad).toEqual([]);
});
