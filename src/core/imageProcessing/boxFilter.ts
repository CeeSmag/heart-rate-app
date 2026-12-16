// Box filter: Gonzalez & Woods, section 3.5 "Box filter kernels", p. 165.
// The simplest smoothing filter: every value becomes the average of its neighbourhood. In one
// dimension it is a centred moving average (T3.5).

/**
 * Average over `half = floor(windowSamples / 2)` neighbours on each side. The kernel gets shorter
 * at both ends. A prefix sum makes the time independent of the kernel size.
 */
export function boxFilter(x: Float64Array, windowSamples: number): Float64Array {
  const n = x.length;
  const half = Math.max(0, Math.floor(windowSamples / 2));
  if (half === 0) return x.slice();

  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    prefix[i + 1] = (prefix[i] ?? 0) + (x[i] ?? 0);
  }

  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - half);
    const hi = Math.min(n - 1, i + half);
    out[i] = ((prefix[hi + 1] ?? 0) - (prefix[lo] ?? 0)) / (hi - lo + 1);
  }
  return out;
}
