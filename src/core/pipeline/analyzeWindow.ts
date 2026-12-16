// Heart rate estimate for one analysis window (T5.1, implementation-plan.md §5.1 steps 5-13).
// Matches `reference_dsp.analyze_window`.
import { defaultConfig, type AppConfig } from '../config';
import {
  butterworthBandpassH,
  filterInFrequencyDomain,
  interpolateLinearly,
  mean,
  negativeAndScale,
  powerSpectrum,
  std,
  unsharpMask,
  unsharpMaskGain,
} from '../imageProcessing/index';
import {
  computeQuality,
  dominantFrequency,
  findPeaks,
  hrFromPeaks,
  refinePeaks,
} from '../dsp/index';
import type { HrEstimate } from '../types';

const MIN_SAMPLES = 16;

/** Normalize, detrend and band-pass a uniformly sampled red signal. Systolic peaks point up. */
export function conditionSignal(
  r: Float64Array,
  cfg: AppConfig = defaultConfig,
): { normalized: Float64Array; detrended: Float64Array; filtered: Float64Array } {
  const { resampleHz, detrendSec } = cfg.signal;
  const { lowHz, highHz, order, padSec } = cfg.bandpass;
  const normalized = negativeAndScale(r);
  const detrended = unsharpMask(normalized, Math.round(detrendSec * resampleHz));
  const filtered = filterInFrequencyDomain(
    detrended,
    resampleHz,
    (f) => butterworthBandpassH(f, lowHz, highHz, order),
    Math.round(padSec * resampleHz),
  );
  return { normalized, detrended, filtered };
}

/** Amplitude that `conditionSignal` leaves at a frequency. */
export function conditioningGain(hz: number, cfg: AppConfig = defaultConfig): number {
  const { resampleHz, detrendSec } = cfg.signal;
  const { lowHz, highHz, order } = cfg.bandpass;
  const filter = butterworthBandpassH(Float64Array.of(hz), lowHz, highHz, order)[0] ?? 0;
  return filter * unsharpMaskGain(hz, Math.round(detrendSec * resampleHz), resampleHz);
}

/** The signal after every step, for the step-by-step page (§10.6). */
export interface WindowTrace {
  /** Frame rate of the camera in this window. */
  fps: number;
  /** Times in ms of the evenly spaced samples below. */
  t: Float64Array;
  resampled: Float64Array;
  normalized: Float64Array;
  detrended: Float64Array;
  filtered: Float64Array;
  /** Power spectrum of `filtered`. */
  f: Float64Array;
  p: Float64Array;
  /** Sub-sample positions of the beats in `filtered`. */
  beats: Float64Array;
  estimate: HrEstimate;
}

/** Returns `null` if the window has too few frames, a low frame rate or a long gap. */
export function analyzeWindow(
  t: Float64Array,
  r: Float64Array,
  clipRatio: Float64Array,
  cfg: AppConfig = defaultConfig,
): WindowTrace | null {
  const { resampleHz, minFps, maxGapMs } = cfg.signal;
  if (t.length < MIN_SAMPLES) return null;
  const uniform = interpolateLinearly(t, r, resampleHz);
  if (uniform.x.length < MIN_SAMPLES || uniform.fps < minFps || uniform.maxGapMs > maxGapMs) {
    return null;
  }
  const { normalized, detrended, filtered } = conditionSignal(uniform.x, cfg);

  const { lowHz, highHz } = cfg.bandpass;
  const { f, p } = powerSpectrum(filtered, resampleHz, cfg.spectrum.nfft);
  const dominantHz = dominantFrequency(f, p, lowHz, highHz, cfg.spectrum.harmonicRatio, (hz) =>
    conditioningGain(hz, cfg),
  ).hz;
  const bpmFft = dominantHz * 60;

  const peaks = findPeaks(filtered, {
    minDistance: Math.round(cfg.peaks.minDistanceSec * resampleHz),
    minProminence: cfg.peaks.minProminenceStd * std(filtered),
  });
  const beats = refinePeaks(filtered, peaks);
  const bpmPeaks = hrFromPeaks(beats, resampleHz, cfg.peaks.minPeaks);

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
  const estimate = {
    bpm: agree ? 0.5 * (bpmFft + bpmPeaks) : bpmFft,
    bpmFft,
    bpmPeaks,
    quality,
    windowEndT: t[t.length - 1] ?? 0,
  };
  return {
    fps: uniform.fps,
    t: uniform.t,
    resampled: uniform.x,
    normalized,
    detrended,
    filtered,
    f,
    p,
    beats,
    estimate,
  };
}
