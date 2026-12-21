/**
 * §9.12 Poster renderer. Opens /dev/poster in headless Chromium (WebGL through SwiftShader),
 * reads the first frame, and writes:
 *   public/hero/maquette-poster-{1600,1024}.{avif,webp}
 *   src/data/poster-labels.json (label anchors at tilt 0, as % of the 1600 × 1300 box)
 * Needs a build (`npm run build`). Run after any change to src/lib/three/**, commit the outputs.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import { buildModel } from '../src/lib/three/model';

const PORT = 4398;
if (
  !existsSync('dist/client/dev/poster/index.html') &&
  !existsSync('dist/client/dev/poster.html')
) {
  console.error('render-poster: no build of /dev/poster. Run `npm run build` first.');
  process.exit(1);
}
const srv = spawn('node', ['scripts/serve.mjs', String(PORT)], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((r) => srv.stdout?.once('data', r));
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1300 },
    deviceScaleFactor: 1,
  });
  page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
  await page.goto(`http://localhost:${PORT}/dev/poster`);
  await page.waitForFunction(() => (window as unknown as { __poster?: unknown }).__poster, null, {
    timeout: 60_000,
  });
  const info = (await page.evaluate(
    () => (window as unknown as { __poster: unknown }).__poster,
  )) as {
    labels: { x: number; y: number }[];
    stats: { calls: number; triangles: number };
  };
  const png = await page.locator('#stage canvas').screenshot({ omitBackground: true });
  mkdirSync('public/hero', { recursive: true });
  for (const w of [1600, 1024]) {
    const img = sharp(png).resize({ width: w });
    await img
      .clone()
      .avif({ quality: 45, effort: 6 })
      .toFile(`public/hero/maquette-poster-${w}.avif`);
    await img.clone().webp({ quality: 75 }).toFile(`public/hero/maquette-poster-${w}.webp`);
  }
  const model = buildModel();
  const labels = model.labels.map((l, k) => ({
    text: l.text,
    side: l.side,
    x: +(((info.labels[k]?.x ?? 0) / 1600) * 100).toFixed(2),
    y: +(((info.labels[k]?.y ?? 0) / 1300) * 100).toFixed(2),
  }));
  mkdirSync('src/data', { recursive: true });
  writeFileSync(
    'src/data/poster-labels.json',
    JSON.stringify({ width: 1600, height: 1300, labels }, null, 2) + '\n',
  );
  console.log('poster: draw calls', info.stats.calls, 'triangles', info.stats.triangles);
  console.log('poster: labels', JSON.stringify(labels));
} finally {
  await browser.close();
  srv.kill();
}
