#!/usr/bin/env node
/**
 * Release 2 §4.3: favicons and app icons from the brand mark. Run `npm run icons`, then commit the
 * files it writes in public/.
 * - favicon.svg: a copy of brand/favicon.svg (the mark on paper, readable on dark tab strips too)
 * - favicon.ico: a 48 × 48 PNG in an ICO wrapper
 * - apple-touch-icon.png (180), icon-192.png, icon-512.png
 * Every PNG is brand/aerion-mark.svg in ink, centred on the paper colour with 20% padding. Both
 * colours come from src/styles/tokens.css.
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const tokens = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name) => {
  const hex = new RegExp(`--${name}:\\s*(#[0-9a-f]{3,8})\\b`, 'i').exec(tokens)?.[1];
  if (!hex) throw new Error(`icons: tokens.css has no colour --${name}`);
  return hex.toUpperCase();
};
const PAPER = token('paper');
const INK = token('ink');

const mark = readFileSync('brand/aerion-mark.svg', 'utf8');
const viewBox = /viewBox="([^"]+)"/.exec(mark)?.[1];
const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(mark)?.[1];
if (!viewBox || !inner) throw new Error('icons: brand/aerion-mark.svg has no viewBox or content');

/** the mark on paper, `pad` of the side on each edge */
const icon = (size, pad = 0.2) => {
  const p = size * pad;
  const m = size - 2 * p;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${PAPER}"/><svg x="${p}" y="${p}" width="${m}" height="${m}" viewBox="${viewBox}">${inner.replace(/currentColor/g, INK)}</svg></svg>`;
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
};

/** one PNG in an ICO container: 6-byte header, one 16-byte directory entry, then the PNG */
const ico = (png, size) => {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(0, 0); // reserved
  head.writeUInt16LE(1, 2); // type: icon
  head.writeUInt16LE(1, 4); // one image
  head.writeUInt8(size, 6);
  head.writeUInt8(size, 7);
  head.writeUInt8(0, 8); // no palette
  head.writeUInt8(0, 9); // reserved
  head.writeUInt16LE(1, 10); // colour planes
  head.writeUInt16LE(32, 12); // bits per pixel
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18); // offset of the PNG
  return Buffer.concat([head, png]);
};

copyFileSync('brand/favicon.svg', 'public/favicon.svg');
writeFileSync('public/favicon.ico', ico(icon(48), 48));
writeFileSync('public/apple-touch-icon.png', icon(180));
writeFileSync('public/icon-192.png', icon(192));
writeFileSync('public/icon-512.png', icon(512));
console.log('icons: favicon.svg, favicon.ico (48), apple-touch-icon (180), icon-192, icon-512');
