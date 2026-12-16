import { describe, expect, it } from 'vitest';
import { iqr, mean, median, quantile, std } from '@core/imageProcessing/index';

describe('stats helpers', () => {
  describe('mean', () => {
    it('averages plain and typed arrays', () => {
      expect(mean([1, 2, 3, 4])).toBe(2.5);
      expect(mean(new Float64Array([10, 20]))).toBe(15);
    });

    it('returns NaN for empty input', () => {
      expect(mean([])).toBeNaN();
    });
  });

  describe('std', () => {
    it('computes population std matching NumPy ddof=0', () => {
      expect(std([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.0, 12);
      expect(std([5])).toBe(0);
    });

    it('returns NaN for empty input', () => {
      expect(std([])).toBeNaN();
    });
  });

  describe('median & quantile', () => {
    it('computes median for odd, even, and singleton inputs', () => {
      expect(median([10, 2, 8])).toBe(8);
      expect(median([1, 2, 3, 4])).toBe(2.5);
      expect(median([42])).toBe(42);
    });

    it('returns NaN for empty or invalid quantiles', () => {
      expect(median([])).toBeNaN();
      expect(quantile([1, 2, 3], -0.1)).toBeNaN();
      expect(quantile([1, 2, 3], 1.5)).toBeNaN();
      expect(quantile([1, 2, 3], NaN)).toBeNaN();
    });
  });

  describe('iqr', () => {
    it('computes Q3 - Q1 with linear interpolation', () => {
      expect(iqr([1, 2, 3, 4, 5])).toBeCloseTo(2.0, 12);
      expect(iqr([10, 20, 30, 40])).toBeCloseTo(15.0, 12);
    });

    it('returns NaN for empty input', () => {
      expect(iqr([])).toBeNaN();
    });
  });
});
