// Mirror and zero padding: Gonzalez & Woods, section 3.5, p. 171 (mirror padding), and
// section 4.6 "Two-dimensional convolution theorem", p. 256 (zero padding against wraparound) (T3.7).
import { nextPow2 } from './fastFourierTransform';

/**
 * Mirror-reflect `pad` samples on each end of `x` (matching `numpy.pad(x, pad, mode='reflect')`).
 * Keeps endpoints continuous without introducing a step jump.
 */
export function mirrorPad(x: Float64Array, padSamples: number): Float64Array {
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

/** Append zeros until `x` has `length` samples. */
export function zeroPad(x: Float64Array, length: number): Float64Array {
  const out = new Float64Array(Math.max(length, x.length));
  out.set(x);
  return out;
}

/**
 * Padding for a filter in the frequency domain: mirrored ends, so that the signal has no jumps
 * there, then zeros to at least twice that length, so that its end cannot wrap around to its
 * beginning. The result has a power of two as length, for the FFT.
 */
export function padForFilter(x: Float64Array, padSamples: number): Float64Array {
  const mirrored = mirrorPad(x, padSamples);
  return zeroPad(mirrored, nextPow2(2 * mirrored.length));
}
