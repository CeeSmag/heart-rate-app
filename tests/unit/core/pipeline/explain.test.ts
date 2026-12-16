import { describe, expect, it } from 'vitest';
import { defaultConfig } from '@core/config';
import { mean, std } from '@core/imageProcessing/index';
import { generateSyntheticPpg, type SyntheticPpgParams } from '@core/dsp/index';
import { explainMeasurement } from '@core/pipeline/explain';
import { HrPipeline } from '@core/pipeline/hrPipeline';
import type { FrameSample } from '@core/types';

const ppg = (params: Partial<SyntheticPpgParams> = {}) =>
  generateSyntheticPpg({ hrBpm: 72, durationSec: 24, snrDb: 20, jitterMs: 4, ...params }).samples;

describe('explainMeasurement (T7.15)', () => {
  const samples = ppg();
  const explanation = explainMeasurement(samples)!;

  it('gives exactly the estimates and the result of the measurement', () => {
    const pipeline = new HrPipeline();
    for (const s of samples) pipeline.push(s);
    expect(explanation.windows.map((w) => w.estimate)).toEqual(pipeline.windows);
    expect(explanation.outcome).toEqual(pipeline.finalize());
    expect(explanation.outcome.result?.bpm).toBe(Math.round(explanation.median ?? 0));
    expect(explanation.accepted).toBe(explanation.windows.length);
  });

  it('starts at the finger and shows a window close to the result', () => {
    const { calibrationSec, windowSec } = defaultConfig.timing;
    const start = explanation.samples[0]?.t ?? 0;
    expect(start).toBeCloseTo(samples[defaultConfig.finger.debounceFrames - 1]?.t ?? NaN, 3);
    expect(((explanation.windows[0]?.t.at(-1) ?? 0) - start) / 1000).toBeCloseTo(
      calibrationSec + windowSec,
      1,
    );
    const typical = explanation.windows[explanation.typical]!.estimate;
    expect(Math.abs(typical.bpm - (explanation.median ?? 0))).toBeLessThan(0.5);
  });

  it('has the signal after each step', () => {
    for (const w of explanation.windows) {
      const { resampleHz } = defaultConfig.signal;
      for (const signal of [w.t, w.normalized, w.detrended, w.filtered]) {
        expect(signal).toHaveLength(w.resampled.length);
      }
      expect((w.t[1] ?? 0) - (w.t[0] ?? 0)).toBeCloseTo(1000 / resampleHz, 6);
      expect(mean(w.normalized)).toBeCloseTo(0, 9);
      expect(std(w.filtered)).toBeLessThan(std(w.normalized));
      expect(w.beats.length).toBeGreaterThanOrEqual(11);
    }
  });

  it('explains a measurement that failed, with its best window', () => {
    const { quality } = defaultConfig;
    const strict = { ...defaultConfig, quality: { ...quality, accept: 0.999 } };
    const failed = explainMeasurement(ppg({ snrDb: 5 }), strict)!;
    expect(failed).toMatchObject({ accepted: 0, median: null, outcome: { result: null } });
    const sqis = failed.windows.map((w) => w.estimate.quality.sqi);
    expect(sqis[failed.typical]).toBe(Math.max(...sqis));
  });

  it('leaves out what was measured before the finger was lifted', () => {
    const shift = (s: FrameSample[], ms: number) => s.map((x) => ({ ...x, t: x.t + ms }));
    const gap = shift(ppg({ durationSec: 2 }), 24_000).map((s) => ({ ...s, r: 10, g: 9, b: 8 }));
    const again = shift(ppg({ hrBpm: 100 }), 26_000);
    const restarted = explainMeasurement([...ppg({ hrBpm: 60 }), ...gap, ...again])!;
    expect(restarted.outcome.result?.bpm).toBe(100);
    expect(restarted.samples[0]?.t).toBeGreaterThan(26_000);
    expect(restarted.windows.every((w) => Math.abs(w.estimate.bpm - 100) < 3)).toBe(true);
  });

  it('is null if nothing could be analysed', () => {
    expect(explainMeasurement([])).toBeNull();
    expect(explainMeasurement(ppg({ durationSec: 8 }))).toBeNull();
    expect(
      explainMeasurement([...ppg(), { t: 24_000, r: 10, g: 9, b: 8, rStd: 1, clipRatio: 0 }]),
    ).not.toBeNull();
  });
});
