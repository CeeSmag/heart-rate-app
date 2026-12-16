// Core data types and interfaces (IMPLEMENTATION_PLAN.md §4).
// Pure TypeScript types — no browser/DOM dependencies.

/** One reduced video frame. Produced on the main thread, consumed by the worker. */
export interface FrameSample {
  /** Presentation time in milliseconds (monotonic, from requestVideoFrameCallback mediaTime). */
  t: number;
  /** Mean channel intensities over the ROI, 0..255. */
  r: number;
  g: number;
  b: number;
  /** Spatial std-dev of the red channel over the ROI (finger coverage uniformity). */
  rStd: number;
  /** Fraction of ROI pixels with R >= 250 (saturation), 0..1. */
  clipRatio: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** RGBA pixels, row by row, as a canvas gives them. */
export interface Picture {
  width: number;
  height: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

/** One camera picture for the step-by-step page. Kept in memory only, never stored or sent. */
export interface CameraPicture {
  full: Picture;
  region: Rect;
  /** The region after shrinking. This is what the app measures. */
  shrunk: Picture;
}

export interface FingerStatus {
  present: boolean;
  reason?: 'too-dark' | 'not-red' | 'non-uniform' | 'saturated';
}

export interface QualityReport {
  /** Combined signal-quality index, 0..1. */
  sqi: number;
  spectralRatio: number; // 0..1
  methodAgreement: number; // 0..1 (FFT vs. peak HR)
  clipPenalty: number; // 0..1
  motionPenalty: number; // 0..1
}

export interface HrEstimate {
  bpm: number;
  bpmFft: number;
  bpmPeaks: number | null;
  quality: QualityReport;
  /** End time (ms) of the analysis window this estimate belongs to. */
  windowEndT: number;
}

export interface MeasurementResult {
  bpm: number;
  confidence: 'high' | 'medium' | 'low';
  sqiMean: number;
  durationSec: number;
  fpsMean: number;
  estimates: HrEstimate[];
  algorithmVersion: string;
}

export type MeasurementOutcome =
  { result: MeasurementResult } | { result: null; reason: 'low-quality' | 'insufficient-data' };

/** Abstraction that lets the pipeline run from a camera, a recording or a generator. */
export interface FrameSource {
  readonly kind: 'camera' | 'recorded' | 'synthetic';
  start(onSample: (s: FrameSample) => void): Promise<SourceInfo>;
  stop(): Promise<void>;
  /** The picture the camera sees now, or `null` if there is none. */
  takePicture?(): CameraPicture | null;
}

export interface SourceInfo {
  width: number;
  height: number;
  torch: 'on' | 'unsupported' | 'failed';
  nominalFps?: number;
  deviceLabel?: string;
}

export interface PipelineUpdate {
  finger: FingerStatus;
  /** Seconds of uninterrupted finger contact, measured in frame time. 0 without a finger. */
  fingerSec: number;
  fps: number;
  waveformTail: Float32Array;
  latest?: HrEstimate;
}

export interface QualityInput {
  f: Float64Array;
  p: Float64Array;
  dominantHz: number;
  bpmFft: number;
  bpmPeaks: number | null;
  rawNormalized: Float64Array;
  meanClipRatio: number;
  lowHz?: number;
  highHz?: number;
  wSpec?: number;
  wAgree?: number;
  wMotion?: number;
  clipFree?: number;
  peakBandHz?: number;
  motionRef?: number;
  slowBpm?: number;
  slowSpectralRatio?: number;
}
