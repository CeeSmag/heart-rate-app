import { describe, expect, it } from 'vitest';
import { mean } from '@core/dsp/stats';

describe('mean', () => {
  it('averages a plain array', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });

  it('works on typed arrays', () => {
    expect(mean(new Float64Array([10, 20]))).toBe(15);
  });

  it('returns NaN for empty input', () => {
    expect(mean([])).toBeNaN();
  });
});
