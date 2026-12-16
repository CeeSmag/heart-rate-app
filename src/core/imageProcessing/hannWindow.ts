// Hann window: Gonzalez & Woods, section 4.6, p. 257 (windowing against frequency leakage), and
// section 5.11, p. 382, Eq. (5-116) with c = 0.5 (T3.9).

/** Symmetric Hann window of length `n`, matching `numpy.hanning(n)`. */
export function hannWindow(n: number): Float64Array {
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
