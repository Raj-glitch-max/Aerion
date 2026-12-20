// Builds the self-hosted, subset woff2 files in public/fonts (§4.6). Run: npm run fonts
// Sources are npm packages (devDependencies), so the build is reproducible.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import subsetFont from 'subset-font';
import * as fontkit from 'fontkit';

const range = (a, b) =>
  Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)).join('');

// Basic Latin + Latin-1 Supplement + every symbol the content and design use (§4.6 list, plus
// a scan of content/*.json and design/*.dc.html: © ° · ½ × – — ‘ ’ “ ” • … ₹ ← ↑ → − ▾ ★ ✓ ✕).
const LATIN =
  range(0x20, 0x7e) +
  range(0xa0, 0xff) +
  '\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9\u2190\u2191\u2192\u2193\u2212\u25BE\u2605\u2713\u2715\u2009\u202F\u2011';

// §4.6 Devanagari unicode-range, minus what is Latin.
const DEVA =
  range(0x900, 0x97f) +
  range(0x1cd0, 0x1cff) +
  '\u200C\u200D\u20B9\u25CC' +
  range(0xa830, 0xa839) +
  range(0xa8e0, 0xa8ff);

const JOBS = [
  {
    out: 'geist-var.woff2',
    src: 'node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2',
    text: LATIN,
    axes: { wght: { min: 400, max: 600 } },
  },
  {
    out: 'geist-mono-var.woff2',
    src: 'node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2',
    text: LATIN,
    axes: { wght: { min: 400, max: 500 } },
  },
  {
    out: 'instrument-serif-italic.woff2',
    src: 'node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2',
    text: range(0x20, 0x7e) + '\u2018\u2019\u201C\u201D\u2013\u2014\u2026',
  },
  {
    out: 'noto-sans-devanagari-var.woff2',
    src: 'node_modules/@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2',
    text: DEVA,
    axes: { wght: { min: 400, max: 600 } },
  },
];

await mkdir('public/fonts', { recursive: true });
for (const job of JOBS) {
  const src = await readFile(job.src);
  const out = await subsetFont(src, job.text, {
    targetFormat: 'woff2',
    ...(job.axes ? { variationAxes: job.axes } : {}),
  });
  await writeFile(`public/fonts/${job.out}`, out);
  const font = fontkit.create(out);
  const missing = [...new Set(job.text)].filter(
    (ch) =>
      ch.codePointAt(0) > 0x20 &&
      !(ch.codePointAt(0) >= 0x7f && ch.codePointAt(0) <= 0x9f) &&
      !font.hasGlyphForCodePoint(ch.codePointAt(0)),
  );
  console.log(
    `${job.out}: ${(out.length / 1024).toFixed(1)}KB` +
      (missing.length
        ? `, not in source: ${missing.map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase()).join(' ')}`
        : ', all glyphs present'),
  );
}
