// Signal Quality Index (SQI) computation (T3.11, implementation-plan.md §5.2).
import { defaultConfig } from '../config';
import type { QualityInput, QualityReport } from '../types';
import { std } from '../imageProcessing/index';

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

/**
 * Compute SQI = clamp(wSpec * S_spec + wAgree * S_agree + wMotion * (1 - motionPenalty) - P_clip, 0, 1).
 *
 * - `spectralRatio` (S_spec): share of in-band power within +-peakBandHz of dominantHz and its 2nd harmonic
 * - `methodAgreement` (S_agree): max(0, 1 - |bpmFft - bpmPeaks| / 10), or 0 when bpmPeaks is null
 * - `motionPenalty`: min(1, std(diff(rawNormalized)) / motionRef)  (S_motion = 1 - motionPenalty)
 * - `clipPenalty` (P_clip): max(0, meanClipRatio - clipFree)
 *
 * Noise and breathing look like a slow pulse. Below `slowBpm` the SQI is halved, which is never
 * enough to be accepted, unless S_spec is at least `slowSpectralRatio`.
 */
export function computeQuality(input: QualityInput): QualityReport {
  const lowHz = input.lowHz ?? defaultConfig.bandpass.lowHz;
  const highHz = input.highHz ?? defaultConfig.bandpass.highHz;
  const wSpec = input.wSpec ?? defaultConfig.quality.wSpec;
  const wAgree = input.wAgree ?? defaultConfig.quality.wAgree;
  const wMotion = input.wMotion ?? defaultConfig.quality.wMotion;
  const clipFree = input.clipFree ?? defaultConfig.quality.clipFree;
  const peakBandHz = input.peakBandHz ?? defaultConfig.quality.peakBandHz;
  const motionRef = input.motionRef ?? defaultConfig.quality.motionRef;
  const slowBpm = input.slowBpm ?? defaultConfig.quality.slowBpm;
  const slowSpectralRatio = input.slowSpectralRatio ?? defaultConfig.quality.slowSpectralRatio;

  // 1. Spectral concentration around fundamental (+ 2nd harmonic if in band)
  const len = Math.min(input.f.length, input.p.length);
  let totalPower = 0;
  let signalPower = 0;
  const harm2 = 2 * input.dominantHz;
  const includeHarm2 = harm2 <= highHz;

  for (let k = 0; k < len; k++) {
    const fk = input.f[k] ?? 0;
    if (fk >= lowHz && fk <= highHz) {
      const pk = input.p[k] ?? 0;
      totalPower += pk;
      if (input.dominantHz > 0) {
        const nearFund = Math.abs(fk - input.dominantHz) <= peakBandHz;
        const nearHarm = includeHarm2 && Math.abs(fk - harm2) <= peakBandHz;
        if (nearFund || nearHarm) {
          signalPower += pk;
        }
      }
    }
  }
  const spectralRatio = totalPower > 0 ? clamp01(signalPower / totalPower) : 0;

  // 2. Agreement between FFT and peak-based HR
  const methodAgreement =
    input.bpmPeaks === null ? 0 : Math.max(0, 1 - Math.abs(input.bpmFft - input.bpmPeaks) / 10);

  // 3. Motion penalty from frame-to-frame derivative dispersion
  let motionPenalty = 1;
  if (input.rawNormalized.length >= 2) {
    const diffs = new Float64Array(input.rawNormalized.length - 1);
    for (let i = 0; i < diffs.length; i++) {
      diffs[i] = (input.rawNormalized[i + 1] ?? 0) - (input.rawNormalized[i] ?? 0);
    }
    const diffStd = std(diffs);
    motionPenalty = clamp01(diffStd / motionRef);
  }
  const sMotion = 1 - motionPenalty;

  // 4. Clipping penalty
  const clipPenalty = clamp01(Math.max(0, input.meanClipRatio - clipFree));

  const doubtful = input.bpmFft < slowBpm && spectralRatio < slowSpectralRatio;
  const sqi =
    (doubtful ? 0.5 : 1) *
    clamp01(wSpec * spectralRatio + wAgree * methodAgreement + wMotion * sMotion - clipPenalty);

  return {
    sqi,
    spectralRatio,
    methodAgreement,
    clipPenalty,
    motionPenalty,
  };
}
