// Region of interest (ROI): Gonzalez & Woods, section 2.6, p. 90.
// The book multiplies the picture by a mask. A rectangle can simply be cut out (T4.1).
import { defaultConfig } from '../config';
import type { Rect } from '../types';

/** Centered rectangle covering `fraction` of each frame dimension. */
export function regionOfInterest(
  frameW: number,
  frameH: number,
  fraction: number = defaultConfig.roi.fraction,
): Rect {
  const w = Math.max(1, Math.floor(frameW * fraction));
  const h = Math.max(1, Math.floor(frameH * fraction));
  return { x: Math.floor((frameW - w) / 2), y: Math.floor((frameH - h) / 2), w, h };
}
