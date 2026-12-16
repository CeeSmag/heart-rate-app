import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

interface Rule {
  headers: { key: string; value: string }[];
}

// Vercel sends these headers with "not found" too. During an update a file can be missing for a
// moment, and a browser would remember that. The service worker keeps the files anyway.
it('never lets browsers keep an answer without asking again', () => {
  const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: Rule[] };
  const keys = headers.flatMap((rule) => rule.headers.map(({ key }) => key.toLowerCase()));
  expect(keys).not.toContain('cache-control');
});
