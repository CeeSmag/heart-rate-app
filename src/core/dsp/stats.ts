// Statistical helpers for DSP and quality/result aggregation (T3.12).

/** Arithmetic mean. Returns NaN for empty input. */
export function mean(x: ArrayLike<number>): number {
  const n = x.length;
  if (n === 0) return NaN;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += x[i] ?? 0;
  }
  return sum / n;
}

/** Population standard deviation (ddof = 0, matching NumPy np.std). Returns NaN for empty input. */
export function std(x: ArrayLike<number>): number {
  const n = x.length;
  if (n === 0) return NaN;
  if (n === 1) return 0;
  const mu = mean(x);
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const d = (x[i] ?? 0) - mu;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / n);
}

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

/** Median (order-statistic filter basis, G&W Ch. 3/5). Returns NaN for empty input. */
export function median(x: ArrayLike<number>): number {
  return quantile(x, 0.5);
}

/** Interquartile range (Q3 - Q1). Returns NaN for empty input. */
export function iqr(x: ArrayLike<number>): number {
  if (x.length === 0) return NaN;
  return quantile(x, 0.75) - quantile(x, 0.25);
}
