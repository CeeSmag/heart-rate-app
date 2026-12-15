// Heart rate estimate for one analysis window (T5.1, IMPLEMENTATION_PLAN.md §5.1 steps 5-13).
// Matches `reference_dsp.analyze_window`.
import { defaultConfig, type AppConfig } from '../config';
import {
  applyFrequencyFilter,
  butterworthBandpassH,
  computeQuality,
  detrendMovingAverage,
  dominantFrequency,
  findPeaks,
  hrFromPeaks,
  mean,
  normalizeSignal,
  powerSpectrum,
  refinePeaks,
  resampleUniform,
  std,
} from '../dsp/index';
import type { HrEstimate } from '../types';

const MIN_SAMPLES = 16;

/** Normalize, detrend and band-pass a uniformly sampled red signal. Systolic peaks point up. */
export function conditionSignal(
  r: Float64Array,
  cfg: AppConfig = defaultConfig,
): { normalized: Float64Array; filtered: Float64Array } {
  const { resampleHz, detrendSec } = cfg.signal;
  const { lowHz, highHz, order, padSec } = cfg.bandpass;
  const normalized = normalizeSignal(r);
  const detrended = detrendMovingAverage(normalized, Math.round(detrendSec * resampleHz));
  const filtered = applyFrequencyFilter(
    detrended,
    resampleHz,
    (f) => butterworthBandpassH(f, lowHz, highHz, order),
    Math.round(padSec * resampleHz),
  );
  return { normalized, filtered };
}

/** Returns `null` if the window has too few frames, a low frame rate or a long gap. */
export function analyzeWindow(
  t: Float64Array,
  r: Float64Array,
  clipRatio: Float64Array,
  cfg: AppConfig = defaultConfig,
): HrEstimate | null {
  const { resampleHz, minFps, maxGapMs } = cfg.signal;
  if (t.length < MIN_SAMPLES) return null;
  const uniform = resampleUniform(t, r, resampleHz);
  if (uniform.x.length < MIN_SAMPLES || uniform.fps < minFps || uniform.maxGapMs > maxGapMs) {
    return null;
  }
  const { normalized, filtered } = conditionSignal(uniform.x, cfg);

  const { lowHz, highHz } = cfg.bandpass;
  const { f, p } = powerSpectrum(filtered, resampleHz, cfg.spectrum.nfft);
  const dominantHz = dominantFrequency(f, p, lowHz, highHz, cfg.spectrum.harmonicRatio).hz;
  const bpmFft = dominantHz * 60;

  const peaks = findPeaks(filtered, {
    minDistance: Math.round(cfg.peaks.minDistanceSec * resampleHz),
    minProminence: cfg.peaks.minProminenceStd * std(filtered),
  });
  const bpmPeaks = hrFromPeaks(refinePeaks(filtered, peaks), resampleHz, cfg.peaks.minPeaks);

  const quality = computeQuality({
    ...cfg.quality,
    f,
    p,
    lowHz,
    highHz,
    dominantHz,
    bpmFft,
    bpmPeaks,
    rawNormalized: normalized,
    meanClipRatio: mean(clipRatio),
  });
  const agree = bpmPeaks !== null && Math.abs(bpmFft - bpmPeaks) <= cfg.fusion.maxDisagreementBpm;
  return {
    bpm: agree ? 0.5 * (bpmFft + bpmPeaks) : bpmFft,
    bpmFft,
    bpmPeaks,
    quality,
    windowEndT: t[t.length - 1] ?? 0,
  };
}
