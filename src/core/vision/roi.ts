// Region-of-interest geometry and single-pass pixel reduction (T4.1).
import { defaultConfig } from '../config';
import type { FrameSample } from '../types';

export type RoiStats = Omit<FrameSample, 't'>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Centered rectangle covering `fraction` of each frame dimension. */
export function centerRoi(
  frameW: number,
  frameH: number,
  fraction: number = defaultConfig.roi.fraction,
): Rect {
  const w = Math.max(1, Math.floor(frameW * fraction));
  const h = Math.max(1, Math.floor(frameH * fraction));
  return { x: Math.floor((frameW - w) / 2), y: Math.floor((frameH - h) / 2), w, h };
}

/**
 * Reduce RGBA pixels to mean R, G, B, the std-dev of R, and the share of pixels with
 * R >= `clipLevel`, in one pass.
 */
export function reduceRoi(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  clipLevel: number = defaultConfig.roi.clipLevel,
): RoiStats {
  const n = w * h;
  if (n <= 0 || pixels.length !== n * 4) {
    throw new RangeError(`reduceRoi: expected ${n * 4} RGBA bytes, got ${pixels.length}`);
  }

  let sumR = 0;
  let sumR2 = 0;
  let sumG = 0;
  let sumB = 0;
  let clipped = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i] ?? 0;
    sumR += r;
    sumR2 += r * r;
    sumG += pixels[i + 1] ?? 0;
    sumB += pixels[i + 2] ?? 0;
    if (r >= clipLevel) clipped++;
  }

  const r = sumR / n;
  return {
    r,
    g: sumG / n,
    b: sumB / n,
    rStd: Math.sqrt(Math.max(0, sumR2 / n - r * r)),
    clipRatio: clipped / n,
  };
}
