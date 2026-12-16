// Image negative: Gonzalez & Woods, section 3.2 "Image negatives", p. 122.
// The book reverses the intensities of a picture, here those of the red signal (T3.5).
import { mean } from './meanAndStandardDeviation';

/**
 * Negative of the red signal, as a share of its mean: x[i] = -(r[i] - mean(r)) / mean(r).
 * Sign inversion makes systolic blood-volume peaks point upward, because increased
 * arterial blood volume absorbs more light and lowers transmitted red intensity.
 */
export function negativeAndScale(r: Float64Array): Float64Array {
  const n = r.length;
  const out = new Float64Array(n);
  if (n === 0) return out;

  const mu = mean(r);
  if (!Number.isFinite(mu) || Math.abs(mu) < 1e-12) {
    return out;
  }

  const invMu = -1 / mu;
  for (let i = 0; i < n; i++) {
    out[i] = ((r[i] ?? 0) - mu) * invMu;
  }
  return out;
}
