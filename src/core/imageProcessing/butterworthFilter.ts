// Butterworth filters: Gonzalez & Woods, section 4.8 "Butterworth lowpass filters", p. 278,
// Eq. (4-117), and section 4.9 "Highpass filters from lowpass filters", p. 285, Eq. (4-121) (T3.6).
// All transfer functions are real and even, so multiplying the DFT gives zero phase shift.

/**
 * Butterworth lowpass transfer function, Eq. (4-117):
 *   H_LP(f) = 1 / (1 + (|f| / highHz)^(2 * order))
 * Note: H_LP(highHz) = 0.5 by Gonzalez & Woods convention.
 */
export function butterworthLowpassH(f: Float64Array, highHz: number, order: number): Float64Array {
  if (!Number.isFinite(highHz) || highHz <= 0) {
    throw new RangeError(`highHz must be positive, got ${highHz}`);
  }
  if (!Number.isFinite(order) || order <= 0) {
    throw new RangeError(`order must be positive, got ${order}`);
  }
  const exp = 2 * order;
  const out = new Float64Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const ratio = Math.abs(f[i] ?? 0) / highHz;
    out[i] = 1 / (1 + Math.pow(ratio, exp));
  }
  return out;
}

/**
 * Butterworth highpass transfer function, Eq. (4-121):
 *   H_HP(0) = 0
 *   H_HP(f) = 1 / (1 + (lowHz / |f|)^(2 * order))  for f != 0
 * Note: H_HP(lowHz) = 0.5 by Gonzalez & Woods convention.
 */
export function butterworthHighpassH(f: Float64Array, lowHz: number, order: number): Float64Array {
  if (!Number.isFinite(lowHz) || lowHz <= 0) {
    throw new RangeError(`lowHz must be positive, got ${lowHz}`);
  }
  if (!Number.isFinite(order) || order <= 0) {
    throw new RangeError(`order must be positive, got ${order}`);
  }
  const exp = 2 * order;
  const out = new Float64Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const absF = Math.abs(f[i] ?? 0);
    if (absF === 0) {
      out[i] = 0;
    } else {
      out[i] = 1 / (1 + Math.pow(lowHz / absF, exp));
    }
  }
  return out;
}

/**
 * Bandpass as the product of both. The book uses 1 - bandreject instead (section 4.10, p. 297):
 *   H_BP(f) = H_HP(f) * H_LP(f)
 */
export function butterworthBandpassH(
  f: Float64Array,
  lowHz: number,
  highHz: number,
  order: number,
): Float64Array {
  if (lowHz >= highHz) {
    throw new RangeError(`lowHz (${lowHz}) must be less than highHz (${highHz})`);
  }
  const hp = butterworthHighpassH(f, lowHz, order);
  const lp = butterworthLowpassH(f, highHz, order);
  const out = new Float64Array(f.length);
  for (let i = 0; i < f.length; i++) {
    out[i] = (hp[i] ?? 0) * (lp[i] ?? 0);
  }
  return out;
}
