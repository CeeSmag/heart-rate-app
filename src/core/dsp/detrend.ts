// Centered moving-average (1D box smoothing) detrending (T3.5, G&W Ch. 3 smoothing spatial filters).

/**
 * How much of a sine of `hz` is left after `detrendMovingAverage`. Negative values are possible
 * for other windows, only the size matters.
 */
export function detrendGain(hz: number, windowSamples: number, fsHz: number): number {
  const width = 2 * Math.floor(windowSamples / 2) + 1;
  const phase = (Math.PI * hz) / fsHz;
  return phase === 0 ? 0 : 1 - Math.sin(width * phase) / (width * Math.sin(phase));
}

/**
 * Subtract a centered symmetric moving average of half-width `Math.floor(windowSamples / 2)`.
 * Uses a prefix-sum buffer for O(N) runtime regardless of window width.
 */
export function detrendMovingAverage(x: Float64Array, windowSamples: number): Float64Array {
  const n = x.length;
  const out = new Float64Array(n);
  if (n === 0) return out;
  if (windowSamples <= 0) {
    out.set(x);
    return out;
  }

  const half = Math.floor(windowSamples / 2);
  if (half === 0) {
    return out; // window width 1 -> moving average equals x -> zero output
  }

  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    prefix[i + 1] = (prefix[i] ?? 0) + (x[i] ?? 0);
  }

  for (let i = 0; i < n; i++) {
    const lo = i - half < 0 ? 0 : i - half;
    const hi = i + half >= n ? n - 1 : i + half;
    const avg = ((prefix[hi + 1] ?? 0) - (prefix[lo] ?? 0)) / (hi - lo + 1);
    out[i] = (x[i] ?? 0) - avg;
  }
  return out;
}
