import { describe, expect, it } from 'vitest';
import { findPeaks, hrFromPeaks, refinePeaks } from '@core/dsp/peaks';

describe('findPeaks & hrFromPeaks (T3.10)', () => {
  it('detects periodic systolic peaks and estimates HR from median IBI', () => {
    const fs = 30;
    const n = 300; // 10 s
    const bpm = 75; // 1.25 Hz -> period = 24 samples
    const x = Float64Array.from({ length: n }, (_, i) =>
      Math.sin((2 * Math.PI * (bpm / 60) * i) / fs),
    );

    const peaks = findPeaks(x, { minDistance: 8, minProminence: 0.5 });
    expect(peaks.length).toBeGreaterThanOrEqual(11);
    const estBpm = hrFromPeaks(refinePeaks(x, peaks), fs, 4);
    expect(estBpm).not.toBeNull();
    expect(Math.abs((estBpm ?? 0) - bpm)).toBeLessThan(1.0);
  });

  it.each([157, 165, 171, 173])(
    'recovers %i BPM although its beat period is not a whole number of samples',
    (bpm) => {
      const fs = 30;
      const x = Float64Array.from({ length: 300 }, (_, i) =>
        Math.sin((2 * Math.PI * (bpm / 60) * i) / fs),
      );
      const peaks = findPeaks(x, { minDistance: 8, minProminence: 0.5 });
      const estBpm = hrFromPeaks(refinePeaks(x, peaks), fs, 4);
      expect(Math.abs((estBpm ?? 0) - bpm)).toBeLessThan(1.0);
    },
  );

  it('keeps peak positions at array edges and on flat tops unchanged', () => {
    const x = new Float64Array([3, 1, 2, 2, 2, 1, 3]);
    expect(Array.from(refinePeaks(x, new Int32Array([0, 3, 6])))).toEqual([0, 3, 6]);
  });

  it('enforces prominence, greedy min-distance, and flat-plateau midpoints', () => {
    // Two close peaks (distance 2, taller at index 4), a tiny noise bump at 9, and a flat plateau at 14..16
    const x = new Float64Array([
      0, 0.5, 0.9, 0.6, 1.5, 0.4, 0, 0.1, 0.15, 0.2, 0.1, 0, 0.5, 1.2, 1.2, 1.2, 0.4, 0,
    ]);
    const peaks = findPeaks(x, { minDistance: 4, minProminence: 0.5 });
    expect(Array.from(peaks)).toEqual([4, 14]);
  });

  it('returns empty peaks or null HR on short or invalid inputs', () => {
    expect(findPeaks(new Float64Array([1, 2]), { minDistance: 2, minProminence: 0.1 }).length).toBe(
      0,
    );
    expect(
      findPeaks(new Float64Array([1, 1, 1, 1]), { minDistance: 1, minProminence: 0.1 }).length,
    ).toBe(0);
    expect(hrFromPeaks(new Float64Array([10, 30, 50]), 30, 4)).toBeNull();
    expect(hrFromPeaks(new Float64Array([10, 30, 50, 70]), 0, 4)).toBeNull();
    expect(hrFromPeaks(new Float64Array([10, 10, 10, 10]), 30, 4)).toBeNull();
  });
});
