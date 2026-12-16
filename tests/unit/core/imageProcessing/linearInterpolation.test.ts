import { describe, expect, it } from 'vitest';
import { interpolateLinearly } from '@core/imageProcessing/index';
import { measureTiming } from '@core/dsp/index';

describe('resampleUniform & measureTiming', () => {
  it('reconstructs a sine wave from ±5 ms jittered timestamps with RMSE < 1%', () => {
    const fs = 30;
    const freqHz = 1.25; // 75 BPM
    const n = 300;
    const t = new Float64Array(n);
    const x = new Float64Array(n);

    // Deterministic pseudo-random jitter in [-5, +5] ms
    let state = 1337;
    const nextRand = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };

    for (let i = 0; i < n; i++) {
      const jitter = i === 0 || i === n - 1 ? 0 : (nextRand() * 2 - 1) * 5;
      t[i] = i * (1000 / fs) + jitter;
      x[i] = Math.sin(2 * Math.PI * freqHz * ((t[i] ?? 0) / 1000));
    }

    const res = interpolateLinearly(t, x, fs);
    expect(res.fps).toBeCloseTo(30, 1);
    expect(res.maxGapMs).toBeLessThan(45);

    let sumSq = 0;
    let refSq = 0;
    for (let k = 0; k < res.t.length; k++) {
      const expected = Math.sin(2 * Math.PI * freqHz * ((res.t[k] ?? 0) / 1000));
      const err = (res.x[k] ?? 0) - expected;
      sumSq += err * err;
      refSq += expected * expected;
    }
    const relRmse = Math.sqrt(sumSq / refSq);
    expect(relRmse).toBeLessThan(0.01); // < 1% RMSE (T3.4 Done criterion)
  });

  it('preserves a linear function exactly across irregular intervals', () => {
    const t = new Float64Array([0, 25, 70, 100, 150, 200]);
    const x = Float64Array.from(t, (ms) => 3 + 0.05 * ms);
    const res = interpolateLinearly(t, x, 20); // every 50 ms
    expect(Array.from(res.t)).toEqual([0, 50, 100, 150, 200]);
    for (let i = 0; i < res.t.length; i++) {
      expect(res.x[i]).toBeCloseTo(3 + 0.05 * (res.t[i] ?? 0), 12);
    }
    expect(res.maxGapMs).toBe(50);
  });

  it('handles edge cases cleanly', () => {
    expect(measureTiming(new Float64Array(0))).toEqual({ fps: 0, maxGapMs: 0, durationSec: 0 });
    expect(measureTiming(new Float64Array([10, 10]))).toEqual({
      fps: 0,
      maxGapMs: 0,
      durationSec: 0,
    });
    const empty = interpolateLinearly(new Float64Array([0]), new Float64Array([1]), 30);
    expect(empty.t.length).toBe(0);
    const badFs = interpolateLinearly(new Float64Array([0, 100]), new Float64Array([1, 2]), 0);
    expect(badFs.t.length).toBe(0);
    const flatT = interpolateLinearly(new Float64Array([5, 5]), new Float64Array([1, 2]), 30);
    expect(flatT.t.length).toBe(0);
    // Duplicate intermediate timestamp
    const dup = interpolateLinearly(
      new Float64Array([0, 50, 50, 100]),
      new Float64Array([0, 5, 5, 10]),
      20,
    );
    expect(dup.x.length).toBe(3);
    expect(dup.x[1]).toBeCloseTo(5, 12);
  });
});
