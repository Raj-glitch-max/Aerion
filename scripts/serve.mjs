// Minimal static server for the built site (dist/client), used by Playwright and Lighthouse CI.
// Mirrors Cloudflare static assets: clean URLs (/pricing → pricing.html) and a real 404 status
// that serves 404.html when it exists (§20.3 "404 status").
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const ROOT = resolve('dist/client');
const PORT = Number(process.argv[2] ?? 4321);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

async function resolvePath(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const base = join(ROOT, clean);
  if (!base.startsWith(ROOT)) return null;
  for (const p of [base, `${base}.html`, join(base, 'index.html')]) {
    if (await isFile(p)) return p;
  }
  return null;
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const file = await resolvePath(pathname);
  if (file) {
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
    return;
  }
  const notFound = join(ROOT, '404.html');
  res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
  res.end((await isFile(notFound)) ? await readFile(notFound) : 'Not found');
}).listen(PORT, () => console.log(`serving ${ROOT} on http://localhost:${PORT}`));
