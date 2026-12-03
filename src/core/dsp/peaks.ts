// Time-domain systolic peak detection and median IBI heart rate (T3.10).
import { median } from './stats';

export interface FindPeaksOptions {
  minDistance: number;
  minProminence: number;
}

/**
 * Find local maxima satisfying minimum topological prominence and minimum sample separation.
 * Matches `reference_dsp.find_peaks` (greedy selection by descending peak height, then sorted).
 */
export function findPeaks(x: Float64Array, opts: FindPeaksOptions): Int32Array {
  const n = x.length;
  if (n < 3) return new Int32Array(0);

  // 1. Collect local maxima (handling flat plateaus by choosing midpoint)
  const candidates: number[] = [];
  let i = 1;
  while (i < n - 1) {
    const prev = x[i - 1] ?? 0;
    const curr = x[i] ?? 0;
    const next = x[i + 1] ?? 0;
    if (curr > prev) {
      if (curr > next) {
        candidates.push(i);
        i++;
      } else if (curr === next) {
        const start = i;
        while (i < n - 1 && (x[i] ?? 0) === (x[i + 1] ?? 0)) {
          i++;
        }
        if (i < n - 1 && (x[i] ?? 0) > (x[i + 1] ?? 0)) {
          candidates.push(Math.floor((start + i) / 2));
        }
        i++;
      } else {
        i++;
      }
    } else {
      i++;
    }
  }

  // 2. Topological prominence filter
  const prominent: number[] = [];
  for (const idx of candidates) {
    const peakVal = x[idx] ?? 0;

    let leftMin = peakVal;
    for (let j = idx - 1; j >= 0; j--) {
      const v = x[j] ?? 0;
      if (v < leftMin) leftMin = v;
      if (v > peakVal) break;
    }

    let rightMin = peakVal;
    for (let j = idx + 1; j < n; j++) {
      const v = x[j] ?? 0;
      if (v < rightMin) rightMin = v;
      if (v > peakVal) break;
    }

    const prominence = peakVal - Math.max(leftMin, rightMin);
    if (prominence >= opts.minProminence) {
      prominent.push(idx);
    }
  }

  if (prominent.length === 0) return new Int32Array(0);

  // 3. Greedy minDistance suppression ordered by descending peak value (tie-break by index)
  prominent.sort((a, b) => {
    const diff = (x[b] ?? 0) - (x[a] ?? 0);
    return diff !== 0 ? diff : a - b;
  });

  const minDist = Math.max(1, Math.round(opts.minDistance));
  const kept: number[] = [];
  for (const idx of prominent) {
    let tooClose = false;
    for (const k of kept) {
      if (Math.abs(idx - k) < minDist) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) kept.push(idx);
  }

  kept.sort((a, b) => a - b);
  return Int32Array.from(kept);
}

/**
 * Estimate heart rate (BPM) from the median inter-beat interval (IBI) of detected peaks.
 * Returns `null` if fewer than `minPeaks` peaks are present (default 4).
 */
export function hrFromPeaks(peakIdx: Int32Array, fsHz: number, minPeaks = 4): number | null {
  if (peakIdx.length < minPeaks || !Number.isFinite(fsHz) || fsHz <= 0) {
    return null;
  }
  const ibisSec = new Float64Array(peakIdx.length - 1);
  for (let i = 0; i < peakIdx.length - 1; i++) {
    ibisSec[i] = ((peakIdx[i + 1] ?? 0) - (peakIdx[i] ?? 0)) / fsHz;
  }
  const medIbi = median(ibisSec);
  if (!Number.isFinite(medIbi) || medIbi <= 0) {
    return null;
  }
  return 60 / medIbi;
}
