import { describe, expect, it } from 'vitest';
import { defaultConfig } from '@core/config';
import { generateSyntheticPpg, type SyntheticPpgParams } from '@core/dsp/index';
import { analyzeWindow } from '@core/pipeline/analyzeWindow';
import { HrPipeline } from '@core/pipeline/hrPipeline';
import type { FrameSample } from '@core/types';
import pipelineGolden from '@tests/fixtures/golden/pipeline_stages.json';

const ppg = (params: Partial<SyntheticPpgParams> = {}) =>
  generateSyntheticPpg({ hrBpm: 72, durationSec: 24, snrDb: 20, ...params }).samples;

const shift = (samples: FrameSample[], ms: number) => samples.map((s) => ({ ...s, t: s.t + ms }));
const dark = (samples: FrameSample[]) => samples.map((s) => ({ ...s, r: 10, g: 9, b: 8 }));

function run(samples: FrameSample[], pipeline = new HrPipeline()) {
  for (const s of samples) pipeline.push(s);
  return pipeline;
}

describe('analyzeWindow (T5.1)', () => {
  it.each(pipelineGolden.windows)(
    'matches the Python reference on $name',
    ({ input, expected }) => {
      const est = analyzeWindow(
        Float64Array.from(input.t),
        Float64Array.from(input.r),
        Float64Array.from(input.clipRatio),
      )?.estimate;
      expect(est?.bpm).toBeCloseTo(expected.bpm, 6);
      expect(est?.bpmFft).toBeCloseTo(expected.bpmFft, 6);
      expect(est?.bpmPeaks).toBeCloseTo(expected.bpmPeaks, 6);
      expect(est?.quality.sqi).toBeCloseTo(expected.quality.sqi, 9);
      expect(est?.windowEndT).toBe(input.t.at(-1));
    },
  );

  it('rejects empty, slow and interrupted windows', () => {
    const analyze = (samples: FrameSample[]) =>
      analyzeWindow(
        Float64Array.from(samples, (s) => s.t),
        Float64Array.from(samples, (s) => s.r),
        Float64Array.from(samples, (s) => s.clipRatio),
      );
    const good = ppg({ durationSec: 10 });
    expect(analyze(good)).not.toBeNull();
    expect(analyze([])).toBeNull();
    expect(analyze(ppg({ durationSec: 10, fsHz: 12 }))).toBeNull();
    expect(analyze(good.filter((s) => s.t < 4000 || s.t > 4300))).toBeNull();
  });
});

describe('HrPipeline (T5.1, T5.2)', () => {
  it('measures a clean signal with high confidence', () => {
    const outcome = run(ppg()).finalize();
    expect(outcome.result).toMatchObject({
      bpm: 72,
      confidence: 'high',
      algorithmVersion: '1.2.0',
    });
    expect(outcome.result?.fpsMean).toBeCloseTo(30, 1);
    expect(outcome.result?.durationSec).toBeCloseTo(23.5, 1);
  });

  it('gives its first estimate after debounce, calibration and one full window', () => {
    const pipeline = new HrPipeline();
    let firstAt = 0;
    for (const s of ppg()) {
      pipeline.push(s);
      if (!firstAt && pipeline.update().latest) firstAt = s.t / 1000;
    }
    const { calibrationSec, windowSec } = defaultConfig.timing;
    const debounceSec = defaultConfig.finger.debounceFrames / 30;
    expect(firstAt).toBeCloseTo(debounceSec + calibrationSec + windowSec, 1);
  });

  it('does not let the calibration period influence the result', () => {
    const samples = ppg();
    const unsettled = samples.map((s) => (s.t < 3400 ? { ...s, r: 110 + s.t / 50 } : s));
    expect(run(unsettled).finalize()).toMatchObject({ result: { bpm: 72, confidence: 'high' } });
  });

  it('is insufficient without a finger or enough time', () => {
    const insufficient = { result: null, reason: 'insufficient-data' };
    expect(new HrPipeline().finalize()).toEqual(insufficient);
    expect(run(dark(ppg())).finalize()).toEqual(insufficient);
    expect(run(ppg({ durationSec: 15 })).finalize()).toEqual(insufficient);
  });

  it('reports low quality when there is no pulse to find', () => {
    const outcome = run(ppg({ acRatio: 0.0001, noiseStd: 6 })).finalize();
    expect(outcome).toEqual({ result: null, reason: 'low-quality' });
  });

  it('reports finger, frame rate and a waveform for display', () => {
    const { finger, fps, waveformTail } = run(ppg()).update();
    const { waveformSec } = defaultConfig.ui;
    expect(finger).toEqual({ present: true });
    expect(fps).toBeCloseTo(30, 6);
    expect(waveformTail).toHaveLength(waveformSec * defaultConfig.signal.resampleHz);
    const beats = waveformTail.filter(
      (v, i, w) => i > 0 && v > 0.005 && v > (w[i - 1] ?? 0) && v >= (w[i + 1] ?? 0),
    );
    expect(beats.length).toBe((72 / 60) * waveformSec);
    expect(new HrPipeline().update()).toMatchObject({
      finger: { present: false },
      fingerSec: 0,
      fps: 0,
    });
  });

  it('ignores frames that arrive twice or out of order', () => {
    const samples = ppg();
    const messy = samples.flatMap((s, i) => [s, s, samples[i - 5] ?? s]);
    expect(run(messy).finalize()).toEqual(run(samples).finalize());
  });
});

describe('robustness (T5.7)', () => {
  it('copes with 20% dropped frames', () => {
    const { result } = run(ppg({ dropRate: 0.2, jitterMs: 4 })).finalize();
    expect(Math.abs((result?.bpm ?? 0) - 72)).toBeLessThanOrEqual(1);
  });

  it('gives no result when the frame rate falls to 12 fps', () => {
    const samples = ppg({ durationSec: 30, fsHz: 12 });
    expect(run(samples).finalize()).toEqual({ result: null, reason: 'insufficient-data' });
  });

  it('starts over when the finger is lifted', () => {
    const first = ppg({ hrBpm: 60 });
    const gap = shift(dark(ppg({ durationSec: 2 })), 24_000);
    const pipeline = run([...first, ...gap]);
    expect(pipeline.update()).toMatchObject({
      finger: { present: false },
      fingerSec: 0,
      latest: undefined,
    });
    expect(pipeline.finalize().result).toBeNull();

    run(shift(ppg({ hrBpm: 100 }), 26_000), pipeline);
    const { result } = pipeline.finalize();
    expect(result?.bpm).toBe(100);
    expect(result?.durationSec).toBeLessThan(24);
  });

  it('keeps going through a very short slip', () => {
    const samples = ppg().map((s) => (s.t > 8000 && s.t < 8200 ? { ...s, r: 60 } : s));
    const pipeline = run(samples);
    expect(pipeline.update().finger.present).toBe(true);
    expect(pipeline.finalize().result?.bpm).toBe(72);
  });
});
