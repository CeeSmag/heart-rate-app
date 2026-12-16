import { describe, expect, it } from 'vitest';
import { fft, fftFreq, fftReal, ifft, nextPow2 } from '@core/imageProcessing/index';
import fftGolden from '@tests/fixtures/golden/fft_vectors.json';

describe('FFT & IFFT (T3.8)', () => {
  it('computes nextPow2 correctly', () => {
    expect(nextPow2(0)).toBe(1);
    expect(nextPow2(1)).toBe(1);
    expect(nextPow2(2)).toBe(2);
    expect(nextPow2(3)).toBe(4);
    expect(nextPow2(300)).toBe(512);
    expect(nextPow2(1024)).toBe(1024);
  });

  it('matches NumPy golden vectors within 1e-9 relative error', () => {
    for (const tc of fftGolden.cases) {
      const x = Float64Array.from(tc.x);
      const { re, im } = fftReal(x, tc.nfft);
      expect(re.length).toBe(tc.nfft);
      expect(im.length).toBe(tc.nfft);

      let errSq = 0;
      let refSq = 0;
      for (let k = 0; k < tc.nfft; k++) {
        const dre = (re[k] ?? 0) - (tc.re[k] ?? 0);
        const dim = (im[k] ?? 0) - (tc.im[k] ?? 0);
        errSq += dre * dre + dim * dim;
        const rre = tc.re[k] ?? 0;
        const rim = tc.im[k] ?? 0;
        refSq += rre * rre + rim * rim;
      }
      const relErr = Math.sqrt(errSq / refSq);
      expect(relErr).toBeLessThan(1e-9);
    }
  });

  it('round-trips FFT -> IFFT back to the original signal', () => {
    const n = 256;
    const x = Float64Array.from(
      { length: n },
      (_, i) => Math.sin((2 * Math.PI * 7 * i) / n) + 0.4 * Math.cos((2 * Math.PI * 19 * i) / n),
    );
    const { re, im } = fftReal(x, n);
    const back = ifft(re, im);

    for (let i = 0; i < n; i++) {
      expect(back.re[i]).toBeCloseTo(x[i] ?? 0, 12);
      expect(back.im[i]).toBeCloseTo(0, 12);
    }
  });

  it('handles length-1 complex FFT and rejects non-power-of-two lengths', () => {
    const single = fft(new Float64Array([3.5]), new Float64Array([-1.2]));
    expect(single.re[0]).toBe(3.5);
    expect(single.im[0]).toBe(-1.2);

    expect(() => fftReal(new Float64Array([1, 2, 3]), 6)).toThrow(RangeError);
    expect(() => ifft(new Float64Array(4), new Float64Array(2))).toThrow(RangeError);
  });

  it('generates signed fftFreq matching NumPy fftfreq', () => {
    const f = fftFreq(8, 8);
    expect(Array.from(f)).toEqual([0, 1, 2, 3, 4, -3, -2, -1]);
  });
});
