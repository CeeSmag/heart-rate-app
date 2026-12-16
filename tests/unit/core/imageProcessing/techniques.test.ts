import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TECHNIQUES } from '@core/imageProcessing/index';

const readme = readFileSync('README.md', 'utf8');

describe('TECHNIQUES (T7.18)', () => {
  it.each(Object.values(TECHNIQUES))('$name is where it says', ({ name, book, file }) => {
    const header = readFileSync(`src/${file}`, 'utf8').split('\nimport ')[0]!;
    const row = readme
      .split('\n')
      .find((line) => line.startsWith('|') && line.toLowerCase().includes(name.toLowerCase()));
    expect(row, `${name} in the README`).toContain(`src/${file}`);
    for (const { section, page } of book) {
      expect(header).toContain(`section ${section}`);
      expect(header).toContain(`p. ${page}`);
      expect(row).toContain(section);
      expect(row).toContain(String(page));
    }
  });
});
