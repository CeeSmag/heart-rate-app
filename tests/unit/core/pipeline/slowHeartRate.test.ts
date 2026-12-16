import { describe, expect, it } from 'vitest';
import { generateSyntheticPpg, type SyntheticPpgParams } from '@core/dsp/index';
import { HrPipeline } from '@core/pipeline/hrPipeline';

/** A slow pulse has a strong echo at twice its rate, which must not be taken for the pulse. */
const ECHOES = [0.2, 0.35, 0.6];

function measure(params: SyntheticPpgParams) {
  const pipeline = new HrPipeline();
  for (const s of generateSyntheticPpg({ durationSec: 24, ...params }).samples) pipeline.push(s);
  return pipeline.finalize().result;
}
const cases = (rates: number[], snrs: number[]) =>
  rates.flatMap((hrBpm) =>
    snrs.flatMap((snrDb) => ECHOES.map((harmonic2Ratio) => ({ hrBpm, snrDb, harmonic2Ratio }))),
  );

describe('slow heart rates', () => {
  it.each(cases([36, 40, 42, 44, 48, 52, 60], [20, 10]))('measures %o', (params) => {
    expect(Math.abs((measure(params)?.bpm ?? 0) - params.hrBpm)).toBeLessThanOrEqual(2);
  });

  it.each(cases([32, 36, 40, 44, 48], [5, 0]))('never shows the echo of a noisy %o', (params) => {
    const result = measure(params);
    if (result) expect(Math.abs(result.bpm - params.hrBpm)).toBeLessThanOrEqual(5);
  });

  it.each(cases([66, 75, 90, 120, 180], [20, 5]))('does not halve %o', (params) => {
    expect(Math.abs((measure(params)?.bpm ?? 0) - params.hrBpm)).toBeLessThanOrEqual(3);
  });
});
