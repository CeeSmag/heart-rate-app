// Time-domain systolic peak detection and median IBI heart rate (T3.10).
import { median } from '../imageProcessing/index';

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
 * Refine integer peak indices to sub-sample positions with parabolic interpolation.
 * At 30 Hz one sample is about 16 BPM at 170 BPM, so whole-sample intervals bias the HR.
 * Matches `reference_dsp.refine_peaks`.
 */
export function refinePeaks(x: Float64Array, peakIdx: Int32Array): Float64Array {
  return Float64Array.from(peakIdx, (k) => {
    if (k <= 0 || k >= x.length - 1) return k;
    const alpha = x[k - 1] ?? 0;
    const beta = x[k] ?? 0;
    const gamma = x[k + 1] ?? 0;
    const denom = alpha - 2 * beta + gamma;
    if (Math.abs(denom) <= 1e-18) return k;
    const delta = (0.5 * (alpha - gamma)) / denom;
    return k + Math.max(-0.5, Math.min(0.5, delta));
  });
}

/**
 * Estimate heart rate (BPM) from the median inter-beat interval (IBI) of peak positions.
 * Takes the sub-sample positions from `refinePeaks`, not the raw `findPeaks` indices.
 * Returns `null` if fewer than `minPeaks` peaks are present (default 4).
 */
export function hrFromPeaks(peakPos: Float64Array, fsHz: number, minPeaks = 4): number | null {
  if (peakPos.length < minPeaks || !Number.isFinite(fsHz) || fsHz <= 0) {
    return null;
  }
  const ibisSec = new Float64Array(peakPos.length - 1);
  for (let i = 0; i < peakPos.length - 1; i++) {
    ibisSec[i] = ((peakPos[i + 1] ?? 0) - (peakPos[i] ?? 0)) / fsHz;
  }
  const medIbi = median(ibisSec);
  if (!Number.isFinite(medIbi) || medIbi <= 0) {
    return null;
  }
  return 60 / medIbi;
}
