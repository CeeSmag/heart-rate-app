// Methods that are not from the textbook. Those from the book are in `core/imageProcessing`.
export { dominantFrequency } from './dominantFrequency';
export { findPeaks, hrFromPeaks, refinePeaks, type FindPeaksOptions } from './peaks';
export { computeQuality } from './quality';
export { RingBuffer } from './ringBuffer';
export { measureTiming, type TimingStats } from './timing';
export {
  generateSyntheticPpg,
  type MotionSpike,
  type SyntheticPpgParams,
  type SyntheticPpgResult,
} from './syntheticPpg';
