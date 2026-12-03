// Signal inversion and DC normalization (T3.5, G&W Ch. 3 intensity transformations).
import { mean } from './stats';

/**
 * Invert and normalize mean-red intensity: x[i] = -(r[i] - mean(r)) / mean(r).
 * Sign inversion makes systolic blood-volume peaks point upward, because increased
 * arterial blood volume absorbs more light and lowers transmitted red intensity.
 */
export function normalizeSignal(r: Float64Array): Float64Array {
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
