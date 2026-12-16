// Power spectrum: Gonzalez & Woods, section 4.6 "Fourier spectrum and phase angle", p. 249,
// Eq. (4-89): P = R^2 + I^2 (T3.9).
import { fftReal } from './fastFourierTransform';
import { hannWindow } from './hannWindow';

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

  const w = hannWindow(n);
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
