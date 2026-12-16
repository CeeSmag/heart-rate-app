// Statistics of the red, green and blue channel of a picture (T4.1).
// RGB color model: Gonzalez & Woods, section 6.2, p. 407.
// Histogram, mean and standard deviation: section 3.3, p. 133 and p. 150.
import { defaultConfig } from '../config';
import type { FrameSample, Picture } from '../types';

/** What is kept of each camera picture. */
export type ChannelStatistics = Omit<FrameSample, 't'>;

/** Position of each channel in the pixels of a picture. */
export const CHANNELS = { red: 0, green: 1, blue: 2 } as const;
export type Channel = keyof typeof CHANNELS;

/**
 * Reduce RGBA pixels to mean R, G, B, the std-dev of R, and the share of pixels with
 * R >= `clipLevel`, in one pass.
 */
export function channelStatistics(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  clipLevel: number = defaultConfig.roi.clipLevel,
): ChannelStatistics {
  const n = w * h;
  if (n <= 0 || pixels.length !== n * 4) {
    throw new RangeError(`channelStatistics: expected ${n * 4} RGBA bytes, got ${pixels.length}`);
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

/** Share of the pixels at each of the 256 intensities of a channel. */
export function histogram({ pixels }: Picture, channel: Channel): Float64Array {
  const bins = new Float64Array(256);
  for (let i = CHANNELS[channel]; i < pixels.length; i += 4) {
    const intensity = pixels[i] ?? 0;
    bins[intensity] = (bins[intensity] ?? 0) + 4 / pixels.length;
  }
  return bins;
}
