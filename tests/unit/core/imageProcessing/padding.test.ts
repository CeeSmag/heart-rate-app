import { describe, expect, it } from 'vitest';
import { boxFilter, padForFilter, unsharpMask, zeroPad } from '@core/imageProcessing/index';

const x = Float64Array.of(1, 2, 3, 4);

describe('padding', () => {
  it('appends zeros and never cuts', () => {
    expect([...zeroPad(x, 6)]).toEqual([1, 2, 3, 4, 0, 0]);
    expect([...zeroPad(x, 2)]).toEqual([1, 2, 3, 4]);
  });

  it('mirrors the ends, then fills with zeros to a power of two', () => {
    const padded = padForFilter(x, 2);
    expect([...padded.subarray(0, 8)]).toEqual([3, 2, 1, 2, 3, 4, 3, 2]);
    expect(padded).toHaveLength(16);
    expect(padded.subarray(8).every((v) => v === 0)).toBe(true);
  });
});

describe('boxFilter', () => {
  it('averages the neighbours, fewer of them at the ends', () => {
    expect([...boxFilter(x, 3)]).toEqual([1.5, 2, 3, 3.5]);
    expect([...boxFilter(x, 1)]).toEqual([1, 2, 3, 4]);
  });

  it('is what the unsharp mask subtracts', () => {
    expect([...unsharpMask(x, 3)]).toEqual([-0.5, 0, 0, 0.5]);
  });
});
