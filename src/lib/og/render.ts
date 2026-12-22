/**
 * Release 2 §4.2 share image, 1200 × 630: paper and ink from tokens.css, the AERION mark and
 * wordmark top left, the page H1 in Geist SemiBold with its Instrument Serif accent, vertically
 * centred, and the page name in Geist Mono at the bottom. No photo, gradient, URL or price.
 * satori lays it out (it reads WOFF, not WOFF2, so the fonts are the Fontsource WOFF files of the
 * families in tokens.css) and resvg turns the SVG into a PNG. Runs at build time only.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import type { Headline, Share } from '../../data/share';
import { token } from '../tokens';

const W = 1200;
const H = 630;
const PAD_X = 72;
const PAD_Y = 64;
/** the design's display size; a headline gets at most three lines at it */
const SIZE = 112;
/** the sizes a headline marked `fit` steps down to until it needs three lines */
const SMALLER = [96, 80, 64];
const LEADING = 0.92;
const MAX_LINES = 3;

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path));

const PAPER = token('paper');
const INK = token('ink');
const INK_2 = token('ink-2');
const ACCENT = token('signal-ink');

const fonts = [
  ['Geist', '@fontsource/geist/files/geist-latin-600-normal.woff', 600, 'normal'],
  ['Geist', '@fontsource/geist/files/geist-latin-500-normal.woff', 500, 'normal'],
  ['Geist Mono', '@fontsource/geist-mono/files/geist-mono-latin-500-normal.woff', 500, 'normal'],
  [
    'Instrument Serif',
    '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff',
    400,
    'italic',
  ],
] as const;
const FONTS = fonts.map(([name, file, weight, style]) => ({
  name,
  data: read(`node_modules/${file}`),
  weight,
  style,
}));

const MARK = `data:image/svg+xml;base64,${Buffer.from(
  read('brand/aerion-mark.svg')
    .toString()
    .replace(/currentColor/g, INK),
).toString('base64')}`;

interface El {
  type: string;
  props: Record<string, unknown>;
}
const el = (type: string, props: Record<string, unknown>, ...children: (El | string)[]): El => ({
  type,
  props: { ...props, children: children.filter((c) => c !== '') },
});

/** text with `\n` as line breaks */
const text = (t: string): (El | string)[] =>
  t.split('\n').flatMap((part, i) => (i ? [el('br', {}), part] : [part]));

const headline = (h: Headline, size: number): El =>
  el(
    'div',
    {
      'data-og': 'headline',
      style: {
        display: 'block',
        width: W - 2 * PAD_X,
        fontFamily: 'Geist',
        fontSize: size,
        fontWeight: 600,
        lineHeight: LEADING,
        letterSpacing: -0.045 * size,
        color: INK,
      },
    },
    ...text(h.a),
    h.acc
      ? el(
          'span',
          {
            style: {
              fontFamily: 'Instrument Serif',
              fontStyle: 'italic',
              fontWeight: 400,
              letterSpacing: -0.01 * size,
              color: ACCENT,
            },
          },
          h.acc,
        )
      : '',
    ...text(h.b),
  );

const card = (s: Share, size: number): El =>
  el(
    'div',
    {
      style: {
        width: W,
        height: H,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        padding: `${PAD_Y}px ${PAD_X}px`,
        backgroundColor: PAPER,
        color: INK,
        fontFamily: 'Geist',
      },
    },
    el(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 16 } },
      el('img', { src: MARK, width: 40, height: 40 }),
      el('span', { style: { fontSize: 24, fontWeight: 500, letterSpacing: 0.14 * 24 } }, 'AERION'),
    ),
    el(
      'div',
      { style: { display: 'flex', flexGrow: 1, alignItems: 'center' } },
      headline(s.headline, size),
    ),
    el(
      'div',
      {
        style: {
          fontFamily: 'Geist Mono',
          fontSize: 15,
          fontWeight: 500,
          lineHeight: 1.4,
          letterSpacing: 0.08 * 15,
          color: INK_2,
        },
      },
      s.label.toUpperCase(),
    ),
  );

/** The card as SVG at one headline size, and how many lines the headline takes. */
async function draw(s: Share, size: number): Promise<{ svg: string; lines: number }> {
  let height = 0;
  const svg = await satori(card(s, size) as unknown as Parameters<typeof satori>[0], {
    width: W,
    height: H,
    fonts: FONTS,
    onNodeDetected: (n) => {
      if (n.props['data-og'] === 'headline') height = n.height;
    },
  });
  return { svg, lines: Math.round(height / (size * LEADING)) };
}

/**
 * The PNG for one share entry. Fails the build if the headline needs more than three lines, unless
 * the entry is marked `fit`.
 */
export async function renderShare(s: Share): Promise<Uint8Array<ArrayBuffer>> {
  let { svg, lines } = await draw(s, SIZE);
  if (s.fit)
    for (const size of SMALLER) if (lines > MAX_LINES) ({ svg, lines } = await draw(s, size));
  if (lines > MAX_LINES)
    throw new Error(
      `og: the ${s.slug} headline needs ${lines} lines at ${SIZE}px (at most ${MAX_LINES}). Use the page's meta title for it instead (Release 2 §4.2).`,
    );
  // a copy on a plain ArrayBuffer: a Response body cannot be a Node Buffer view in the DOM types
  return new Uint8Array(new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng());
}
