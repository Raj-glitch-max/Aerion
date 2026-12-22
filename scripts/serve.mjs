// Minimal static server for the built site (dist/client, or the folder given after the port), used
// by Playwright and Lighthouse CI.
// Mirrors Cloudflare static assets: clean URLs (/about → about.html) and a real 404 status
// that serves 404.html when it exists (§20.3 "404 status"), and Brotli/gzip for text types as
// Cloudflare does in production, so Lighthouse measures transfer sizes as users get them (D-033).
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const ROOT = resolve(process.argv[3] ?? 'dist/client');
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

const TEXT = /^(text\/|application\/(json|xml|manifest)|image\/svg)/;
const cache = new Map();

function send(req, res, status, type, body) {
  const accept = String(req.headers['accept-encoding'] ?? '');
  const headers = { 'content-type': type, vary: 'accept-encoding' };
  if (TEXT.test(type) && body.length > 1024) {
    const enc = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
    if (enc) {
      // a hash of the whole body: a same-length edit (.16s → .14s) must not hit a stale entry
      const key = `${enc}:${createHash('sha1').update(body).digest('hex')}`;
      let out = cache.get(key);
      if (!out) {
        out =
          enc === 'br'
            ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })
            : gzipSync(body, { level: 9 });
        cache.set(key, out);
      }
      res.writeHead(status, { ...headers, 'content-encoding': enc });
      res.end(out);
      return;
    }
  }
  res.writeHead(status, headers);
  res.end(body);
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const file = await resolvePath(pathname);
  if (file) {
    send(req, res, 200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
    return;
  }
  const notFound = join(ROOT, '404.html');
  const body = (await isFile(notFound)) ? await readFile(notFound) : Buffer.from('Not found');
  send(req, res, 404, 'text/html; charset=utf-8', body);
}).listen(PORT, () => console.log(`serving ${ROOT} on http://localhost:${PORT}`));
