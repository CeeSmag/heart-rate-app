// Serves the production build with the headers and rewrites of vercel.json, so that browser tests
// notice a Content Security Policy that breaks the app (T10.2). Run: node tools/serveDist.ts
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

interface VercelConfig {
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

const DIST = 'dist';
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as VercelConfig;
const matches = (source: string, path: string) => new RegExp(`^${source}$`).test(path);
const isFile = (file: string) => statSync(file, { throwIfNoEntry: false })?.isFile() === true;

const server = createServer((req, res) => {
  const path = normalize(new URL(req.url ?? '/', 'http://localhost').pathname);
  for (const rule of config.headers.filter((h) => matches(h.source, path))) {
    for (const { key, value } of rule.headers) res.setHeader(key, value);
  }
  const rewrite = config.rewrites.find((r) => matches(r.source, path));
  const file = [path, join(path, 'index.html'), rewrite?.destination]
    .flatMap((p) => (p ? [join(DIST, p)] : []))
    .find(isFile);
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, () => console.log(`Serving ${DIST} on http://localhost:${port}`));
