// Full-page screenshots at 390 and 1440 for the definition of done (PROGRESS.md).
// Usage: npm run shots -- <phase> [/path ...]   (serves dist/client; run npm run build first)
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [phase = '0', ...paths] = process.argv.slice(2);
const pages = paths.length ? paths : ['/'];
const PORT = 4323;
const out = `docs/shots/phase-${phase}`;
await mkdir(out, { recursive: true });

const server = spawn('node', ['scripts/serve.mjs', String(PORT)], { stdio: 'pipe' });
await new Promise((ok) => server.stdout.once('data', ok));

const browser = await chromium.launch();
try {
  for (const width of [390, 1440]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    for (const p of pages) {
      await page.goto(`http://localhost:${PORT}${p}`, { waitUntil: 'networkidle' });
      const name = p === '/' ? 'home' : p.replace(/^\//, '').replaceAll('/', '-');
      const file = `${out}/${name}-${width}.png`;
      await page.screenshot({ path: file, fullPage: true });
      console.log(file);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
