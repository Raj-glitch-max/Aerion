/**
 * §14.9 Share images and icons. Needs a build. For every page in the sitemap it reads the H1 from
 * the built page (no JS, so no split lines; serif accents kept), sets it on /dev/og, fits it
 * (112px down, no word broken, height ≤ 330px) and screenshots 1200 × 630 into public/og/<slug>.png.
 * Icons come from brand/app-icon.svg through sharp. Run `npm run build && npm run og && npm run build`.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';

const PORT = 4397;
const SITE = 'https://aerion.example';
if (!existsSync('dist/client/dev/og.html') || !existsSync('dist/client/sitemap-0.xml')) {
  console.error('render-og: no build. Run `npm run build` first.');
  process.exit(1);
}
const paths = [
  ...readFileSync('dist/client/sitemap-0.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g),
].map((m) => (m[1] ?? '').replace(SITE, '') || '/');
const slug = (p: string) => (p === '/' ? 'home' : p.slice(1).replace(/\//g, '-'));

// icons (§14.9): touch icon and PWA sizes from the app icon; a maskable one with the mark inside
// the 80% safe circle; favicon.ico as a single 32px PNG inside an ICO wrapper
const appIcon = readFileSync('brand/app-icon.svg');
const mark = appIcon.toString().match(/<g [\s\S]*<\/g>/)?.[0] ?? '';
const maskable = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#F5F3EE"/>${mark.replace('translate(20 20) scale(0.196078)', 'translate(27.5 27.5) scale(0.147059)')}</svg>`,
);
const png = (src: Buffer, size: number) =>
  sharp(src, { density: 600 }).resize(size, size).png().toBuffer();
writeFileSync('public/apple-touch-icon.png', await png(appIcon, 180));
writeFileSync('public/icon-192.png', await png(appIcon, 192));
writeFileSync('public/icon-512.png', await png(appIcon, 512));
writeFileSync('public/icon-maskable-512.png', await png(maskable, 512));
const fav = await png(readFileSync('brand/favicon.svg'), 32);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0);
ico.writeUInt16LE(1, 2);
ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6);
ico.writeUInt8(32, 7);
ico.writeUInt16LE(1, 10);
ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(fav.length, 14);
ico.writeUInt32LE(22, 18);
writeFileSync('public/favicon.ico', Buffer.concat([ico, fav]));

// page functions are strings: tsx would otherwise inject its __name helper into the page
const H1_TEXT = `(h) => {
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const walk = (n) => {
    if (n.nodeType === 3) return esc(n.textContent || '');
    if (!(n instanceof HTMLElement)) return '';
    if (getComputedStyle(n).display === 'none' || n.getAttribute('aria-hidden') === 'true') return '';
    if (n.tagName === 'BR') return '<br>';
    const inner = [...n.childNodes].map(walk).join('');
    return n.classList.contains('sr') ? '<span class="sr">' + inner + '</span>' : inner;
  };
  return [...h.childNodes].map(walk).join('').replace(/\\s+/g, ' ').trim();
}`;
const FIT = `(inner) => {
  const h = document.getElementById('h');
  if (!h) return 0;
  h.innerHTML = inner;
  let s = 112;
  const fits = () => {
    h.style.fontSize = s + 'px';
    return h.scrollWidth <= h.clientWidth && h.offsetHeight <= 330;
  };
  while (!fits() && s > 48) s -= 4;
  return s;
}`;

const srv = spawn('node', ['scripts/serve.mjs', String(PORT)], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((r) => srv.stdout?.once('data', r));
const browser = await chromium.launch();
try {
  mkdirSync('public/og', { recursive: true });
  const src = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 900 },
  });
  const og = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await og.goto(`http://localhost:${PORT}/dev/og`);
  const home = await og.locator('#h').innerHTML();
  for (const p of paths) {
    let html = home;
    if (p !== '/') {
      await src.goto(`http://localhost:${PORT}${p}`);
      html = String(await src.evaluate(`(${H1_TEXT})(document.querySelector('main h1'))`));
    }
    const size = await og.evaluate(`(${FIT})(${JSON.stringify(html)})`);
    await og.evaluate('document.fonts.ready');
    const buf = await og.locator('#og').screenshot({ type: 'png' });
    const out = await sharp(buf)
      .png({ compressionLevel: 9, palette: true, quality: 90 })
      .toBuffer();
    writeFileSync(`public/og/${slug(p)}.png`, out);
    console.log(`og ${slug(p)}: ${String(size)}px, ${Math.round(out.length / 1024)}KB  ${html}`);
  }
} finally {
  await browser.close();
  srv.kill();
}
