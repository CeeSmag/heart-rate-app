// Filtering in the frequency domain: Gonzalez & Woods, section 4.7 "Summary of steps for filtering
// in the frequency domain", p. 266 (T3.7).
import { fftFreq, fftReal, ifft } from './fastFourierTransform';
import { padForFilter } from './padding';

/**
 * Apply a real, symmetric transfer function `H(f)` to `x`, with the steps of the book:
 *   1. Pad the signal: mirrored ends of `padSamples`, then zeros
 *   2. Fourier transform
 *   3. Multiply by H(f), which is real and symmetric, so nothing is shifted in time
 *   4. Inverse Fourier transform
 *   5. Cut the original length out of the result
 */
export function filterInFrequencyDomain(
  x: Float64Array,
  fsHz: number,
  H: (f: Float64Array) => Float64Array,
  padSamples: number,
): Float64Array {
  const n = x.length;
  if (n === 0) return new Float64Array(0);
  if (!Number.isFinite(fsHz) || fsHz <= 0) {
    throw new RangeError(`fsHz must be positive, got ${fsHz}`);
  }

  const padded = padForFilter(x, padSamples);
  const { re, im } = fftReal(padded, padded.length);
  const transfer = H(fftFreq(padded.length, fsHz));
  for (let k = 0; k < padded.length; k++) {
    const hk = transfer[k] ?? 0;
    re[k] = (re[k] ?? 0) * hk;
    im[k] = (im[k] ?? 0) * hk;
  }

  const pad = Math.min(Math.max(0, Math.floor(padSamples)), n - 1);
  return ifft(re, im).re.slice(pad, pad + n);
}
