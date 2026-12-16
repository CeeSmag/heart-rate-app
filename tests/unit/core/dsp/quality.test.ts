import { describe, expect, it } from 'vitest';
import { powerSpectrum } from '@core/imageProcessing/index';
import { computeQuality, dominantFrequency } from '@core/dsp/index';

describe('computeQuality (T3.11)', () => {
  it('assigns high SQI to a clean periodic PPG signal with matching estimators', () => {
    const fs = 30;
    const n = 300;
    const hz = 1.2; // 72 BPM
    const sig = Float64Array.from(
      { length: n },
      (_, i) => 0.015 * Math.sin((2 * Math.PI * hz * i) / fs),
    );
    const { f, p } = powerSpectrum(sig, fs, 2048);
    const dom = dominantFrequency(f, p, 0.7, 3.5);

    const report = computeQuality({
      f,
      p,
      dominantHz: dom.hz,
      bpmFft: dom.hz * 60,
      bpmPeaks: 72.2,
      rawNormalized: sig,
      meanClipRatio: 0.05,
    });

    expect(report.spectralRatio).toBeGreaterThan(0.95);
    expect(report.methodAgreement).toBeGreaterThan(0.95);
    expect(report.clipPenalty).toBe(0);
    expect(report.motionPenalty).toBeLessThan(0.3);
    expect(report.sqi).toBeGreaterThan(0.9);
  });

  it('penalizes missing peaks, broadband noise, heavy motion, and high clipping', () => {
    const f = new Float64Array([0.5, 1.0, 1.5, 2.0, 2.5, 3.0]);
    const p = new Float64Array([1, 1, 1, 1, 1, 1]); // flat spectrum
    // Large frame-to-frame jumps
    const jumpy = new Float64Array([0, 0.1, -0.1, 0.1, -0.1, 0.1]);

    const report = computeQuality({
      f,
      p,
      dominantHz: 1.5,
      bpmFft: 90,
      bpmPeaks: null,
      rawNormalized: jumpy,
      meanClipRatio: 0.85,
    });

    expect(report.methodAgreement).toBe(0);
    expect(report.motionPenalty).toBe(1);
    expect(report.clipPenalty).toBeCloseTo(0.55, 12);
    expect(report.sqi).toBe(0); // clamped to 0
  });

  it('needs a clear pulse to accept a slow heart rate', () => {
    const f = Float64Array.from({ length: 31 }, (_, i) => 0.5 + i * 0.1);
    const sqi = (bpm: number, share: number) => {
      // `share` of the power at the pulse, the rest at 3.4 Hz
      const p = f.map((hz) => (Math.abs(hz - bpm / 60) < 0.05 ? share : 0));
      p[29] = 1 - share;
      const input = { f, p, dominantHz: bpm / 60, bpmFft: bpm, bpmPeaks: bpm, meanClipRatio: 0 };
      return computeQuality({ ...input, rawNormalized: new Float64Array(300) }).sqi;
    };
    expect(sqi(42, 0.8)).toBeCloseTo(0.9, 6);
    expect(sqi(42, 0.7)).toBeLessThan(0.5);
    expect(sqi(60, 0.7)).toBeCloseTo(0.85, 6);
  });

  it('handles zero-power spectrum and single-sample normalized array safely', () => {
    const report = computeQuality({
      f: new Float64Array([1.0, 2.0]),
      p: new Float64Array([0, 0]),
      dominantHz: 0,
      bpmFft: 0,
      bpmPeaks: 60,
      rawNormalized: new Float64Array([0]),
      meanClipRatio: 0,
    });
    expect(report.spectralRatio).toBe(0);
    expect(report.motionPenalty).toBe(1);
    expect(report.sqi).toBe(0);
  });
});
