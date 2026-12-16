// Frame timing diagnostics (T3.4). Not a technique of the book.

export interface TimingStats {
  fps: number;
  maxGapMs: number;
  durationSec: number;
}

/** Measure achieved FPS, largest inter-frame gap (ms), and span (s) from timestamps in ms. */
export function measureTiming(t: Float64Array): TimingStats {
  const n = t.length;
  if (n < 2) {
    return { fps: 0, maxGapMs: 0, durationSec: 0 };
  }
  let maxGapMs = 0;
  for (let i = 1; i < n; i++) {
    const dt = (t[i] ?? 0) - (t[i - 1] ?? 0);
    if (dt > maxGapMs) maxGapMs = dt;
  }
  const durationSec = ((t[n - 1] ?? 0) - (t[0] ?? 0)) / 1000;
  if (durationSec <= 0) {
    return { fps: 0, maxGapMs, durationSec: 0 };
  }
  return {
    fps: (n - 1) / durationSec,
    maxGapMs,
    durationSec,
  };
}
