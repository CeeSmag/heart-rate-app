import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { defaultConfig } from '@core/config';
import { median } from '@core/imageProcessing/index';
import { generateSyntheticPpg } from '@core/dsp/index';
import { analyzeWindow } from '@core/pipeline/analyzeWindow';

function estimateSessionMedian(
  t: Float64Array,
  r: Float64Array,
  clip: Float64Array,
): { bpm: number; acceptedCount: number } {
  const cfg = defaultConfig;
  const winMs = cfg.timing.windowSec * 1000;
  const hopMs = cfg.timing.hopSec * 1000;
  const tStart = t[0] ?? 0;
  const tLast = t[t.length - 1] ?? 0;

  const accepted: number[] = [];
  for (let winEnd = tStart + winMs; winEnd <= tLast + 1e-6; winEnd += hopMs) {
    const winStart = winEnd - winMs;
    let lo = 0;
    while (lo < t.length && (t[lo] ?? 0) < winStart) lo++;
    let hi = lo;
    while (hi < t.length && (t[hi] ?? 0) <= winEnd) hi++;
    if (hi - lo >= 16) {
      const est = analyzeWindow(t.slice(lo, hi), r.slice(lo, hi), clip.slice(lo, hi))?.estimate;
      if (est && est.quality.sqi >= cfg.quality.accept) {
        accepted.push(est.bpm);
      }
    }
  }
  return { bpm: median(accepted), acceptedCount: accepted.length };
}

describe('Property-based DSP tests with fast-check (T3.14)', () => {
  it('estimates any HR in [38, 180] BPM at SNR >= 10 dB within <= 3 BPM error (FFT estimator)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 38, max: 180, noNaN: true }),
        fc.double({ min: 10, max: 30, noNaN: true }),
        fc.double({ min: 0, max: 4, noNaN: true }),
        fc.integer({ min: 1, max: 100_000 }),
        (hrBpm, snrDb, jitterMs, seed) => {
          const syn = generateSyntheticPpg({
            hrBpm,
            durationSec: 10,
            fsHz: 30,
            snrDb,
            jitterMs,
            driftPerSec: 0.2,
            seed,
          });
          const est = analyzeWindow(syn.t, syn.r, syn.clipRatio)?.estimate;
          expect(Math.abs((est?.bpmFft ?? 0) - hrBpm)).toBeLessThanOrEqual(3.0);
          expect(est?.quality.sqi).toBeGreaterThanOrEqual(0.5);
        },
      ),
      { numRuns: 50 },
    );
  });

  it('estimates any HR in [38, 180] BPM at SNR >= 10 dB within <= 3 BPM via sliding-window median fusion', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 38, max: 180, noNaN: true }),
        fc.double({ min: 10, max: 30, noNaN: true }),
        fc.double({ min: 0, max: 4, noNaN: true }),
        fc.integer({ min: 1, max: 100_000 }),
        (hrBpm, snrDb, jitterMs, seed) => {
          const syn = generateSyntheticPpg({
            hrBpm,
            durationSec: 16,
            fsHz: 30,
            snrDb,
            jitterMs,
            driftPerSec: 0.2,
            seed,
          });
          const { bpm, acceptedCount } = estimateSessionMedian(syn.t, syn.r, syn.clipRatio);
          expect(acceptedCount).toBeGreaterThanOrEqual(5);
          expect(Math.abs(bpm - hrBpm)).toBeLessThanOrEqual(3.0);
        },
      ),
      { numRuns: 40 },
    );
  });
});
