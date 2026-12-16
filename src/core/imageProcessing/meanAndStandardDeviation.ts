// Mean and standard deviation: Gonzalez & Woods, section 3.3 "Using histogram statistics for image
// enhancement", p. 150, Eqs. (3-25) and (3-26). They measure brightness and contrast (T3.12).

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
