// Every technique from the textbook that the app uses, in the order it uses them. One file each,
// named after the technique. Section and page are at the top of each file and in `techniques.ts`.
//
// R. C. Gonzalez & R. E. Woods, Digital Image Processing, 4th ed., global edition (Pearson, 2018).
//
// Methods that are not from the book are in `core/dsp`.

// On each camera picture
export { regionOfInterest } from './regionOfInterest';
export {
  CHANNELS,
  channelStatistics,
  histogram,
  type Channel,
  type ChannelStatistics,
} from './channelStatistics';
export { thresholdFinger, thresholdRules, type ThresholdRule } from './thresholding';

// On the red signal over time
export { interpolateLinearly, type InterpolationResult } from './linearInterpolation';
export { negativeAndScale } from './imageNegative';
export { boxFilter } from './boxFilter';
export { unsharpMask, unsharpMaskGain } from './unsharpMask';
export { mirrorPad, padForFilter, zeroPad } from './padding';
export { fft, fftFreq, fftReal, ifft, nextPow2, type ComplexArray } from './fastFourierTransform';
export {
  butterworthBandpassH,
  butterworthHighpassH,
  butterworthLowpassH,
} from './butterworthFilter';
export { filterInFrequencyDomain } from './frequencyDomainFilter';
export { hannWindow } from './hannWindow';
export { powerSpectrum } from './powerSpectrum';
export { iqr, median, quantile } from './median';

// Used by several of them
export { mean, std } from './meanAndStandardDeviation';

export { TECHNIQUES, type TechniqueName } from './techniques';
