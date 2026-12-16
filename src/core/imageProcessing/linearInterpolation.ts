// Linear interpolation: Gonzalez & Woods, section 2.4 "Image interpolation", p. 77.
// The book resizes pictures with it. Here it reads the signal at evenly spaced times (T3.4).
import { measureTiming } from '../dsp/timing';

export interface InterpolationResult {
  t: Float64Array;
  x: Float64Array;
  fps: number;
  maxGapMs: number;
}

/**
 * Linearly interpolate irregularly sampled (t [ms], x) onto a uniform grid at `fsHz`.
 * Assumes `t` is monotonically non-decreasing and has the same length as `x`.
 */
export function interpolateLinearly(
  t: Float64Array,
  x: Float64Array,
  fsHz: number,
): InterpolationResult {
  const n = Math.min(t.length, x.length);
  if (n < 2 || !Number.isFinite(fsHz) || fsHz <= 0) {
    return { t: new Float64Array(0), x: new Float64Array(0), fps: 0, maxGapMs: 0 };
  }

  const timing = measureTiming(t.subarray(0, n));
  const t0 = t[0] ?? 0;
  const tEnd = t[n - 1] ?? t0;
  if (tEnd <= t0) {
    return { t: new Float64Array(0), x: new Float64Array(0), fps: 0, maxGapMs: timing.maxGapMs };
  }

  const dtMs = 1000 / fsHz;
  const outLen = Math.floor((tEnd - t0) / dtMs) + 1;
  const tOut = new Float64Array(outLen);
  const xOut = new Float64Array(outLen);

  let j = 0;
  for (let k = 0; k < outLen; k++) {
    const tk = t0 + k * dtMs;
    tOut[k] = tk;
    while (j < n - 2 && (t[j + 1] ?? 0) < tk) {
      j++;
    }
    const tLo = t[j] ?? 0;
    const tHi = t[j + 1] ?? tLo;
    const xLo = x[j] ?? 0;
    const xHi = x[j + 1] ?? xLo;
    const span = tHi - tLo;
    if (span <= 0) {
      xOut[k] = xLo;
    } else {
      const alpha = Math.min(1, Math.max(0, (tk - tLo) / span));
      xOut[k] = xLo + alpha * (xHi - xLo);
    }
  }

  return {
    t: tOut,
    x: xOut,
    fps: timing.fps,
    maxGapMs: timing.maxGapMs,
  };
}
