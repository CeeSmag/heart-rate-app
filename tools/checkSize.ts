// Fails if the app got too big to download quickly (T10.7). Run after a build:
// node tools/checkSize.ts
import { globSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 200;

// Everything a first visit loads. The spike pages are for development and loaded by nobody else.
const files = globSync(['dist/index.html', 'dist/*.js', 'dist/assets/*.{js,css}']).filter(
  (file) => !file.includes('spike'),
);
if (files.length < 4) throw new Error('No build found. Run `npm run build` first.');

const sizes = files
  .map((file) => ({ file, kb: gzipSync(readFileSync(file)).length / 1000 }))
  .sort((a, b) => b.kb - a.kb);
const total = sizes.reduce((sum, { kb }) => sum + kb, 0);

for (const { file, kb } of sizes) console.log(`${kb.toFixed(1).padStart(7)} kB  ${file}`);
console.log(`${total.toFixed(1).padStart(7)} kB  total, gzipped. Limit: ${LIMIT_KB} kB`);
if (total > LIMIT_KB) {
  console.error('The app is too big.');
  process.exitCode = 1;
}
