// Local preview of dist/ with clean URLs (/services -> services.html), like the live host.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

async function find(urlPath) {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, '');
  const candidates = clean === '' ? ['index.html'] : [clean, clean + '.html'];
  for (const c of candidates) {
    const file = path.join(DIST, c);
    if (!file.startsWith(DIST)) return null;
    try { if ((await fs.stat(file)).isFile()) return file; } catch {}
  }
  return null;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = await find(url.pathname);
  const target = file || path.join(DIST, '404.html');
  res.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[path.extname(target)] || 'application/octet-stream' });
  res.end(await fs.readFile(target));
}).listen(PORT, () => console.log(`Preview: http://localhost:${PORT}`));
