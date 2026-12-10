import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { defaultConfig } from '@core/config';
import {
  applyFrequencyFilter,
  butterworthBandpassH,
  computeQuality,
  detrendMovingAverage,
  dominantFrequency,
  findPeaks,
  generateSyntheticPpg,
  hrFromPeaks,
  mean,
  median,
  normalizeSignal,
  powerSpectrum,
  resampleUniform,
  std,
} from '@core/dsp/index';

function estimateWindow(
  t: Float64Array,
  r: Float64Array,
  clip: Float64Array,
): { bpm: number; bpmFft: number; sqi: number } {
  const cfg = defaultConfig;
  const resampled = resampleUniform(t, r, cfg.signal.resampleHz);
  const normalized = normalizeSignal(resampled.x);
  const detrended = detrendMovingAverage(
    normalized,
    Math.round(cfg.signal.detrendSec * cfg.signal.resampleHz),
  );
  const filtered = applyFrequencyFilter(
    detrended,
    cfg.signal.resampleHz,
    (f) => butterworthBandpassH(f, cfg.bandpass.lowHz, cfg.bandpass.highHz, cfg.bandpass.order),
    Math.round(cfg.bandpass.padSec * cfg.signal.resampleHz),
  );
  const { f, p } = powerSpectrum(filtered, cfg.signal.resampleHz, cfg.spectrum.nfft);
  const dom = dominantFrequency(
    f,
    p,
    cfg.bandpass.lowHz,
    cfg.bandpass.highHz,
    cfg.spectrum.harmonicRatio,
  );
  const bpmFft = dom.hz * 60;
  const peaks = findPeaks(filtered, {
    minDistance: Math.round(cfg.peaks.minDistanceSec * cfg.signal.resampleHz),
    minProminence: cfg.peaks.minProminenceStd * std(filtered),
  });
  const bpmPeaks = hrFromPeaks(peaks, cfg.signal.resampleHz, cfg.peaks.minPeaks);
  const quality = computeQuality({
    f,
    p,
    dominantHz: dom.hz,
    bpmFft,
    bpmPeaks,
    rawNormalized: normalized,
    meanClipRatio: mean(clip),
  });
  const bpm =
    bpmPeaks === null || Math.abs(bpmFft - bpmPeaks) > cfg.fusion.maxDisagreementBpm
      ? bpmFft
      : 0.5 * (bpmFft + bpmPeaks);
  return { bpm, bpmFft, sqi: quality.sqi };
}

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
      const est = estimateWindow(t.subarray(lo, hi), r.subarray(lo, hi), clip.subarray(lo, hi));
      if (est.sqi >= cfg.quality.accept) {
        accepted.push(est.bpm);
      }
    }
  }
  return { bpm: median(accepted), acceptedCount: accepted.length };
}

// The spec allows up to 3 BPM error. An estimate exactly 3 BPM off can come out as
// 3.0000000000000284 after floating-point subtraction (seen on Node 22 in CI), so allow a
// tolerance far below anything clinically meaningful.
const MAX_BPM_ERROR = 3.0 + 1e-9;

describe('Property-based DSP tests with fast-check (T3.14)', () => {
  it('estimates any HR in [45, 180] BPM at SNR >= 10 dB within <= 3 BPM error (FFT estimator)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 45, max: 180, noNaN: true }),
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
          const { bpmFft, sqi } = estimateWindow(syn.t, syn.r, syn.clipRatio);
          expect(Math.abs(bpmFft - hrBpm)).toBeLessThanOrEqual(MAX_BPM_ERROR);
          expect(sqi).toBeGreaterThanOrEqual(0.5);
        },
      ),
      { numRuns: 50 },
    );
  });

  it('estimates any HR in [45, 180] BPM at SNR >= 10 dB within <= 3 BPM via sliding-window median fusion', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 45, max: 180, noNaN: true }),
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
          expect(Math.abs(bpm - hrBpm)).toBeLessThanOrEqual(MAX_BPM_ERROR);
        },
      ),
      { numRuns: 40 },
    );
  });
});
