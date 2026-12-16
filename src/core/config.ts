// Single source of truth for all algorithm and runtime parameters (implementation-plan.md §6).
// Any change to algorithm parameters must bump ALGORITHM_VERSION.
export const ALGORITHM_VERSION = '1.2.0';

export const defaultConfig = {
  camera: { width: 320, height: 240, frameRate: 30, facingMode: 'environment' as const },
  roi: { fraction: 0.5, size: 64, clipLevel: 250 },
  finger: {
    minRed: 100,
    minRedGreenRatio: 2.0,
    maxRedStd: 30,
    maxClipRatio: 0.6,
    debounceFrames: 15,
  },
  timing: { calibrationSec: 3, measurementSec: 20, windowSec: 10, hopSec: 1, bufferSec: 30 },
  signal: { resampleHz: 30, minFps: 15, maxGapMs: 200, detrendSec: 1.0 },
  bandpass: { lowHz: 0.5, highHz: 3.5, order: 2, padSec: 1 }, // frequency-domain Butterworth (G&W Ch. 4)
  spectrum: { nfft: 2048, harmonicRatio: 1 },
  peaks: { minDistanceSec: 0.28, minProminenceStd: 0.3, minPeaks: 4 },
  fusion: { maxDisagreementBpm: 8 },
  quality: {
    wSpec: 0.5,
    wAgree: 0.3,
    wMotion: 0.2,
    clipFree: 0.3,
    accept: 0.5,
    peakBandHz: 0.15,
    motionRef: 0.02,
    slowBpm: 50,
    slowSpectralRatio: 0.75,
  },
  result: { minAccepted: 5, highSqi: 0.75, highIqr: 4, mediumSqi: 0.6 },
  ui: { waveformSec: 5, fingerTimeoutSec: 30, maxSessionSec: 60 },
} as const;

/** Same shape as `defaultConfig`, but any value is allowed (for tests and debug overrides). */
type Widen<T> = T extends number
  ? number
  : T extends string
    ? string
    : { readonly [K in keyof T]: Widen<T[K]> };

export type AppConfig = Widen<typeof defaultConfig>;
export type FingerConfig = AppConfig['finger'];
