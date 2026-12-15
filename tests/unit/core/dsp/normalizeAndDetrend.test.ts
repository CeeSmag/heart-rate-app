import { describe, expect, it } from 'vitest';
import { detrendGain, detrendMovingAverage } from '@core/dsp/detrend';
import { normalizeSignal } from '@core/dsp/normalize';
import { mean } from '@core/dsp/stats';

describe('normalizeSignal', () => {
  it('inverts sign and normalizes by mean', () => {
    const r = new Float64Array([198, 200, 202]); // mean = 200
    const norm = normalizeSignal(r);
    expect(norm[0]).toBeCloseTo(0.01, 12);
    expect(norm[1]).toBeCloseTo(0, 12);
    expect(norm[2]).toBeCloseTo(-0.01, 12);
    expect(mean(norm)).toBeCloseTo(0, 12);
  });

  it('guards against empty and near-zero mean inputs', () => {
    expect(normalizeSignal(new Float64Array(0)).length).toBe(0);
    expect(Array.from(normalizeSignal(new Float64Array([0, 0, 0])))).toEqual([0, 0, 0]);
  });
});

describe('detrendMovingAverage', () => {
  it('removes a constant offset and an interior linear ramp while preserving a 1.5 Hz sine', () => {
    const fs = 30;
    const n = 300;
    const pureSine = new Float64Array(n);
    const ramped = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      pureSine[i] = Math.sin(2 * Math.PI * 1.5 * t);
      ramped[i] = (pureSine[i] ?? 0) + 5.0 + 0.8 * t;
    }

    const det = detrendMovingAverage(ramped, 30);
    // Check interior away from half-window edges
    let maxDiff = 0;
    for (let i = 30; i < n - 30; i++) {
      // Moving average of 1.5 Hz over 1 s (~1.5 cycles) has a small residual, but linear ramp is gone
      maxDiff = Math.max(maxDiff, Math.abs((det[i] ?? 0) - (pureSine[i] ?? 0)));
    }
    expect(maxDiff).toBeLessThan(0.25);

    // Pure linear ramp -> exactly 0 in the interior
    const rampOnly = Float64Array.from({ length: 200 }, (_, i) => 10 + 0.3 * i);
    const detRamp = detrendMovingAverage(rampOnly, 30);
    for (let i = 20; i < 180; i++) {
      expect(detRamp[i]).toBeCloseTo(0, 12);
    }
  });

  it('handles empty and small window sizes', () => {
    expect(detrendMovingAverage(new Float64Array(0), 10).length).toBe(0);
    const x = new Float64Array([1, 2, 3]);
    expect(Array.from(detrendMovingAverage(x, 0))).toEqual([1, 2, 3]);
    expect(Array.from(detrendMovingAverage(x, 1))).toEqual([0, 0, 0]);
  });
});

describe('detrendGain', () => {
  it.each([0.5, 0.7, 1, 1.4, 2.5])('is what detrending leaves of a sine of %d Hz', (hz) => {
    const sine = Float64Array.from({ length: 600 }, (_, i) =>
      Math.sin((2 * Math.PI * hz * i) / 30),
    );
    const inner = detrendMovingAverage(sine, 30).subarray(20, 580);
    const ratio = inner.reduce((sum, v, i) => sum + v * (sine[i + 20] ?? 0), 0);
    const size = sine.subarray(20, 580).reduce((sum, v) => sum + v * v, 0);
    expect(ratio / size).toBeCloseTo(detrendGain(hz, 30, 30), 2);
  });

  it('is zero for a constant', () => {
    expect(detrendGain(0, 30, 30)).toBe(0);
  });
});
