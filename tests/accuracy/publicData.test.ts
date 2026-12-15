// Runs the calculation of the app on the public recordings (T11.9). They are too big for Git, so
// this only runs where research/convert_public_data.py was run, and never in CI. The results go
// to datasets/public/results.csv, where research/public_accuracy.py compares them.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultConfig, type AppConfig } from '@core/config';
import { analyzeWindow } from '@core/pipeline/analyzeWindow';
import { HrPipeline } from '@core/pipeline/hrPipeline';
import { parseSamplesCsv } from '@core/samplesCsv';
import type { FrameSample } from '@core/types';

const INDEX = 'datasets/public/converted/index.csv';
const { timing, quality, finger } = defaultConfig;

/** These cameras use other colour settings, so here only the calculation is tested. */
const anyColour: AppConfig = {
  ...defaultConfig,
  finger: { ...finger, minRed: 0, minRedGreenRatio: 0 },
};

/** A whole measurement, stopped at the same time as in the app. */
function measure(samples: FrameSample[]) {
  const pipeline = new HrPipeline(anyColour);
  for (const s of samples) {
    pipeline.push(s);
    const started = pipeline.startedAt;
    if (started !== null && s.t - started >= (timing.calibrationSec + timing.measurementSec) * 1000)
      break;
  }
  const { result } = pipeline.finalize();
  return { bpm: result?.bpm, sqi: result?.sqiMean, confidence: result?.confidence };
}

/** Recordings of 10 s are too short for that. They are one single part of a measurement. */
function measurePart(samples: FrameSample[]) {
  const column = (name: 't' | 'r' | 'clipRatio') => Float64Array.from(samples, (s) => s[name]);
  const part = analyzeWindow(column('t'), column('r'), column('clipRatio'))?.estimate;
  const sqi = part?.quality.sqi ?? 0;
  return { bpm: sqi >= quality.accept ? part?.bpm : undefined, sqi, confidence: undefined };
}

const isFinger = (s: FrameSample) =>
  s.r >= finger.minRed && s.r / Math.max(s.g, 1) >= finger.minRedGreenRatio;

describe.runIf(existsSync(INDEX))('public recordings (T11.9)', () => {
  it('writes the results', { timeout: 120_000 }, () => {
    const [header = '', ...lines] = readFileSync(INDEX, 'utf8').trim().split('\n');
    const rows = lines.map((line) => {
      const samples = parseSamplesCsv(
        readFileSync(`datasets/${line.slice(0, line.indexOf(','))}`, 'utf8'),
      );
      const { bpm, sqi, confidence } = line.includes('butppg')
        ? measurePart(samples)
        : measure(samples);
      const fingerShare = samples.filter(isFinger).length / samples.length;
      return [line, bpm ?? '', sqi ?? '', confidence ?? '', fingerShare].join(',');
    });
    const columns = `${header},app_bpm,sqi,confidence,finger_share`;
    writeFileSync('datasets/public/results.csv', [columns, ...rows].join('\n') + '\n');
    expect(rows.length).toBeGreaterThan(2000);
  });
});
