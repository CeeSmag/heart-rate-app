// CSV format of recordings, as used in `datasets/` (T4.7, T4.13).
import type { FrameSample } from './types';

const COLUMNS = ['t', 'r', 'g', 'b', 'rStd', 'clipRatio'] as const;

export function parseSamplesCsv(csv: string): FrameSample[] {
  const [header = '', ...lines] = csv.trim().split(/\r?\n/);
  const names = header.split(',').map((name) => name.trim());
  const missing = COLUMNS.filter((c) => !names.includes(c));
  if (missing.length > 0) throw new Error(`CSV is missing column(s): ${missing.join(', ')}`);

  return lines.map((line, i) => {
    const cells = line.split(',');
    const read = (column: (typeof COLUMNS)[number]) => {
      const cell = cells[names.indexOf(column)]?.trim();
      const value = cell ? Number(cell) : NaN;
      if (!Number.isFinite(value)) throw new Error(`CSV line ${i + 2}: "${column}" is no number`);
      return value;
    };
    return {
      t: read('t'),
      r: read('r'),
      g: read('g'),
      b: read('b'),
      rStd: read('rStd'),
      clipRatio: read('clipRatio'),
    };
  });
}

/** Times are written relative to the first sample. */
export function formatSamplesCsv(samples: readonly FrameSample[]): string {
  const t0 = samples[0]?.t ?? 0;
  const lines = samples.map((s) =>
    COLUMNS.map((c) => (c === 't' ? (s.t - t0).toFixed(3) : s[c].toFixed(5))).join(','),
  );
  return [COLUMNS.join(','), ...lines].join('\n') + '\n';
}
