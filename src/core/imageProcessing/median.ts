// Median and other order statistics: Gonzalez & Woods, section 3.6 "Order-statistic (nonlinear)
// filters", p. 174, and section 5.3 "Order-statistic filters", p. 330 (T3.12).
// The book replaces a pixel by the median of its neighbours. Here the median of all windows is the
// heart rate, and for the same reason: single wrong values do not change it.

/** Linear-interpolation quantile in [0, 1], matching NumPy's default percentile method. */
export function quantile(x: ArrayLike<number>, q: number): number {
  const n = x.length;
  if (n === 0 || q < 0 || q > 1 || Number.isNaN(q)) return NaN;
  const sorted = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    sorted[i] = x[i] ?? 0;
  }
  sorted.sort();
  if (n === 1) return sorted[0] ?? NaN;
  const pos = q * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  const vLo = sorted[lo] ?? 0;
  const vHi = sorted[hi] ?? 0;
  return vLo + frac * (vHi - vLo);
}

/** Returns NaN for empty input. */
export function median(x: ArrayLike<number>): number {
  return quantile(x, 0.5);
}

/** Interquartile range (Q3 - Q1). Returns NaN for empty input. */
export function iqr(x: ArrayLike<number>): number {
  if (x.length === 0) return NaN;
  return quantile(x, 0.75) - quantile(x, 0.25);
}
