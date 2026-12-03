// Frequency-domain filtering with reflection + zero padding (T3.7, G&W Ch. 4).
import { fftFreq, fftReal, ifft, nextPow2 } from './fft';

/**
 * Mirror-reflect `pad` samples on each end of `x` (matching `numpy.pad(x, pad, mode='reflect')`).
 * Keeps endpoints continuous without introducing a step jump.
 */
export function reflectPad(x: Float64Array, padSamples: number): Float64Array {
  const n = x.length;
  if (n === 0) return new Float64Array(0);
  const pad = Math.min(Math.max(0, Math.floor(padSamples)), Math.max(0, n - 1));
  if (pad === 0) {
    const copy = new Float64Array(n);
    copy.set(x);
    return copy;
  }

  const out = new Float64Array(n + 2 * pad);
  // Left mirror: x[pad], x[pad - 1], ..., x[1]
  for (let i = 0; i < pad; i++) {
    out[i] = x[pad - i] ?? 0;
  }
  // Original signal
  out.set(x, pad);
  // Right mirror: x[n - 2], x[n - 3], ..., x[n - 1 - pad]
  for (let i = 0; i < pad; i++) {
    out[pad + n + i] = x[n - 2 - i] ?? 0;
  }
  return out;
}

/**
 * Apply a real, symmetric frequency-domain transfer function `H(f)` to signal `x`:
 *   1. Reflection-pad by `padSamples` on each side (reduces edge transients)
 *   2. Zero-pad to power-of-two `nfft >= 2 * paddedLength` (eliminates wraparound error, G&W Ch. 4)
 *   3. Forward FFT -> multiply by H(f) -> inverse FFT
 *   4. Crop back to original length `x.length`
 */
export function applyFrequencyFilter(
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

  const pad = Math.min(Math.max(0, Math.floor(padSamples)), Math.max(0, n - 1));
  const padded = reflectPad(x, pad);
  const nfft = nextPow2(2 * padded.length);

  const { re, im } = fftReal(padded, nfft);
  const freqs = fftFreq(nfft, fsHz);
  const transfer = H(freqs);

  for (let k = 0; k < nfft; k++) {
    const hk = transfer[k] ?? 0;
    re[k] = (re[k] ?? 0) * hk;
    im[k] = (im[k] ?? 0) * hk;
  }

  const { re: filteredFull } = ifft(re, im);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = filteredFull[pad + i] ?? 0;
  }
  return out;
}
