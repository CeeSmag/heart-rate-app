// Recordings -> RecordedFrameSource -> HrPipeline, with the error per file (T5.6, T10.5).
// `npm run accuracy` prints the tables. An intended change of the algorithm that changes the
// error needs a new value in baseline.json, together with a new ALGORITHM_VERSION.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALGORITHM_VERSION } from '@core/config';
import { HrPipeline } from '@core/pipeline/hrPipeline';
import { parseSamplesCsv } from '@core/samplesCsv';
import { RecordedFrameSource } from '@services/frameSource/RecordedFrameSource';
import baseline from './baseline.json' with { type: 'json' };

/** Requirement: mean absolute error at rest, in BPM. */
const TARGET = 5;
/** Allowed loss against the baseline before CI fails, in BPM. */
const TOLERANCE = 0.5;

interface Row {
  file: string;
  refBpm: number | null;
  bad: boolean;
  bpm: number | null;
  confidence: string;
}

async function measure(index: string): Promise<Row[]> {
  const [header = '', ...lines] = readFileSync(index, 'utf8').trim().split('\n');
  const names = header.split(',');
  return Promise.all(
    lines.map(async (line) => {
      const cells = line.split(',');
      const cell = (name: string) => cells[names.indexOf(name)] ?? '';
      const samples = parseSamplesCsv(readFileSync(`datasets/${cell('file')}`, 'utf8'));
      const pipeline = new HrPipeline();
      await new RecordedFrameSource(samples, 'fast').start((s) => pipeline.push(s));
      const outcome = pipeline.finalize();
      return {
        file: cell('file'),
        refBpm: cell('ref_bpm') ? Number(cell('ref_bpm')) : null,
        bad: cell('quality_label') === 'bad',
        bpm: outcome.result?.bpm ?? null,
        confidence: outcome.result === null ? outcome.reason : outcome.result.confidence,
      };
    }),
  );
}

const errors = (rows: Row[]) =>
  rows.flatMap((r) => (r.bpm !== null && r.refBpm !== null ? [Math.abs(r.bpm - r.refBpm)] : []));
const average = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;

function report(title: string, rows: Row[]): void {
  const clean = errors(rows.filter((r) => !r.bad));
  const lines = rows.map(
    (r) =>
      `  ${r.file.padEnd(44)} ref ${String(r.refBpm ?? '?').padStart(3)}  app ${String(r.bpm ?? '-').padStart(3)}  ${r.confidence}`,
  );
  const mae = clean.length ? `${average(clean).toFixed(2)} BPM over ${clean.length}` : 'unknown';
  console.log([title, ...lines, `  MAE on clean recordings: ${mae}`].join('\n'));
}

describe('accuracy on recordings (T5.6)', () => {
  it('meets the target on the committed dataset', async () => {
    const rows = await measure('datasets/index.csv');
    report('Synthetic dataset', rows);
    const clean = rows.filter((r) => !r.bad);
    expect(clean.filter((r) => r.bpm === null)).toEqual([]);
    const mae = average(errors(clean));
    expect(mae).toBeLessThanOrEqual(TARGET);
    expect(mae, 'worse than the baseline').toBeLessThanOrEqual(baseline.mae + TOLERANCE);
    expect(baseline.algorithmVersion, 'baseline.json is outdated').toBe(ALGORITHM_VERSION);
    for (const r of rows.filter((row) => row.bad)) {
      expect(r.bpm === null || r.confidence === 'low', r.file).toBe(true);
    }
  });

  // Real recordings stay on the development computer, so this only reports and never fails CI.
  it.runIf(existsSync('datasets/raw/index.csv'))('reports on real recordings', async () => {
    report('Real recordings', await measure('datasets/raw/index.csv'));
  });
});
