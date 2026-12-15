// Hann window, power spectrum, parabolic interpolation & harmonic check (T3.9, G&W Ch. 4).
import { fftReal } from './fft';

/** Symmetric Hann window of length `n`, matching `numpy.hanning(n)`. */
export function hann(n: number): Float64Array {
  if (n <= 0) return new Float64Array(0);
  const out = new Float64Array(n);
  if (n === 1) {
    out[0] = 1;
    return out;
  }
  const denom = n - 1;
  for (let i = 0; i < n; i++) {
    out[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
  }
  return out;
}

/**
 * Compute the one-sided power spectrum `|X(f)|^2` after applying a Hann window
 * and zero-padding to power-of-two `nfft`.
 */
export function powerSpectrum(
  x: Float64Array,
  fsHz: number,
  nfft: number,
): { f: Float64Array; p: Float64Array } {
  const n = x.length;
  if (n === 0) {
    return { f: new Float64Array(0), p: new Float64Array(0) };
  }
  if (!Number.isFinite(fsHz) || fsHz <= 0) {
    throw new RangeError(`fsHz must be positive, got ${fsHz}`);
  }

  const w = hann(n);
  const windowed = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    windowed[i] = (x[i] ?? 0) * (w[i] ?? 0);
  }

  const { re, im } = fftReal(windowed, nfft);
  const half = (nfft >> 1) + 1;
  const f = new Float64Array(half);
  const p = new Float64Array(half);
  const df = fsHz / nfft;

  for (let k = 0; k < half; k++) {
    f[k] = k * df;
    const rk = re[k] ?? 0;
    const ik = im[k] ?? 0;
    p[k] = rk * rk + ik * ik;
  }
  return { f, p };
}

function parabolicRefine(f: Float64Array, p: Float64Array, k: number): number {
  const fk = f[k] ?? 0;
  if (k <= 0 || k >= p.length - 1 || f.length < 2) {
    return fk;
  }
  const alpha = p[k - 1] ?? 0;
  const beta = p[k] ?? 0;
  const gamma = p[k + 1] ?? 0;
  const denom = alpha - 2 * beta + gamma;
  if (Math.abs(denom) <= 1e-18) {
    return fk;
  }
  let delta = (0.5 * (alpha - gamma)) / denom;
  if (delta < -0.5) delta = -0.5;
  if (delta > 0.5) delta = 0.5;
  const df = (f[1] ?? 0) - (f[0] ?? 0);
  return fk + delta * df;
}

/**
 * Find the dominant spectral peak within `[minHz, maxHz]`, refine with parabolic interpolation,
 * and apply the 2nd-harmonic guard: if there is a peak near `f_peak / 2` (within band) with at
 * least `harmonicRatio` of its power, `f_peak` is only an echo and the slower one is returned.
 *
 * `gain` is the amplitude that the filters before left at a frequency. Slow pulses lose most of
 * theirs, so the guard compares the powers from before the filters.
 */
export function dominantFrequency(
  f: Float64Array,
  p: Float64Array,
  minHz: number,
  maxHz: number,
  harmonicRatio = 0.5,
  gain: (hz: number) => number = () => 1,
): { hz: number; power: number } {
  const len = Math.min(f.length, p.length);
  if (len === 0) return { hz: 0, power: 0 };

  let firstInBand = -1;
  let lastInBand = -1;
  let kMax = -1;
  let maxPower = -1;

  for (let k = 0; k < len; k++) {
    const fk = f[k] ?? 0;
    if (fk >= minHz && fk <= maxHz) {
      if (firstInBand === -1) firstInBand = k;
      lastInBand = k;
      const pk = p[k] ?? 0;
      if (pk > maxPower) {
        maxPower = pk;
        kMax = k;
      }
    }
  }

  if (kMax === -1) return { hz: 0, power: 0 };
  if (maxPower <= 0) return { hz: f[kMax] ?? 0, power: 0 };

  const hz = parabolicRefine(f, p, kMax);

  // Guard against locking onto the 2nd harmonic (IMPLEMENTATION_PLAN.md §5.1 step 10)
  const halfTarget = hz / 2;
  if (halfTarget >= minHz && len > 1) {
    const df = (f[1] ?? 0) - (f[0] ?? 0);
    if (df > 0) {
      const kHalfCenter = Math.round(halfTarget / df);
      const lo = Math.max(firstInBand, kHalfCenter - 1);
      const hi = Math.min(lastInBand, kHalfCenter + 1);
      if (lo <= hi) {
        let kHalf = lo;
        let halfPower = p[lo] ?? 0;
        for (let k = lo + 1; k <= hi; k++) {
          const pk = p[k] ?? 0;
          if (pk > halfPower) {
            halfPower = pk;
            kHalf = k;
          }
        }
        const isPeak = halfPower >= (p[kHalf - 1] ?? 0) && halfPower >= (p[kHalf + 1] ?? 0);
        const before = halfPower * gain(hz) ** 2;
        if (isPeak && before >= harmonicRatio * maxPower * gain(f[kHalf] ?? 0) ** 2) {
          return { hz: parabolicRefine(f, p, kHalf), power: halfPower };
        }
      }
    }
  }

  return { hz, power: maxPower };
}
