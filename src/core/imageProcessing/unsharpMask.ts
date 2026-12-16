// Unsharp mask: Gonzalez & Woods, section 3.6 "Unsharp masking and highboost filtering", p. 182,
// Eq. (3-55): mask = f - smoothed f.
// The book adds the mask to the picture to sharpen it. Here the mask itself is used: it is the
// signal without its slow drift, which is called detrending (T3.5).
import { boxFilter } from './boxFilter';

/** `x` minus its box-filtered version. */
export function unsharpMask(x: Float64Array, windowSamples: number): Float64Array {
  if (windowSamples <= 0) return x.slice();
  const smoothed = boxFilter(x, windowSamples);
  return x.map((v, i) => v - (smoothed[i] ?? 0));
}

/**
 * How much of a sine of `hz` is left after `unsharpMask`. Negative values are possible for other
 * windows, only the size matters.
 */
export function unsharpMaskGain(hz: number, windowSamples: number, fsHz: number): number {
  const width = 2 * Math.floor(windowSamples / 2) + 1;
  const phase = (Math.PI * hz) / fsHz;
  return phase === 0 ? 0 : 1 - Math.sin(width * phase) / (width * Math.sin(phase));
}
