import { describe, expect, it } from 'vitest';
import { centerRoi, reduceRoi } from '@core/vision/roi';

type Rgb = [number, number, number];
const rgba = (...px: Rgb[]) => Uint8ClampedArray.from(px.flatMap(([r, g, b]) => [r, g, b, 255]));

describe('reduceRoi (T4.1)', () => {
  it('computes channel means, red std-dev and clip ratio', () => {
    const stats = reduceRoi(rgba([100, 10, 1], [200, 20, 2], [250, 30, 3], [250, 40, 4]), 2, 2);
    expect(stats.r).toBe(200);
    expect(stats.g).toBe(25);
    expect(stats.b).toBe(2.5);
    expect(stats.rStd).toBeCloseTo(Math.sqrt((100 ** 2 + 0 + 50 ** 2 + 50 ** 2) / 4), 12);
    expect(stats.clipRatio).toBe(0.5);
  });

  it('reports zero spread on a uniform patch and ignores alpha', () => {
    const px = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < px.length; i += 4) px.set([187, 40, 20, i % 256], i);
    expect(reduceRoi(px, 64, 64)).toEqual({ r: 187, g: 40, b: 20, rStd: 0, clipRatio: 0 });
  });

  it('counts clipping from the clip level upwards', () => {
    expect(reduceRoi(rgba([249, 0, 0], [250, 0, 0]), 2, 1).clipRatio).toBe(0.5);
  });

  it('rejects a buffer that does not match the dimensions', () => {
    expect(() => reduceRoi(new Uint8ClampedArray(12), 2, 2)).toThrow(RangeError);
    expect(() => reduceRoi(new Uint8ClampedArray(0), 0, 0)).toThrow(RangeError);
  });
});

describe('centerRoi', () => {
  it('centers half of the frame', () => {
    expect(centerRoi(320, 240, 0.5)).toEqual({ x: 80, y: 60, w: 160, h: 120 });
  });

  it('never returns an empty rectangle', () => {
    expect(centerRoi(1, 1, 0.5)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});
