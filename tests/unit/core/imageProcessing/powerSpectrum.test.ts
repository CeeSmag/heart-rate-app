import { describe, expect, it } from 'vitest';
import { hannWindow, powerSpectrum } from '@core/imageProcessing/index';
import { dominantFrequency } from '@core/dsp/index';

describe('spectrum helpers (T3.9)', () => {
  it('creates a symmetric Hann window matching np.hanning', () => {
    expect(hannWindow(0).length).toBe(0);
    expect(Array.from(hannWindow(1))).toEqual([1]);
    const w = hannWindow(5);
    expect(w[0]).toBeCloseTo(0, 12);
    expect(w[1]).toBeCloseTo(0.5, 12);
    expect(w[2]).toBeCloseTo(1.0, 12);
    expect(w[3]).toBeCloseTo(0.5, 12);
    expect(w[4]).toBeCloseTo(0, 12);
  });

  it('recovers a non-bin-centered sine frequency with high precision via parabolic interpolation', () => {
    const fs = 30;
    const n = 300;
    const trueHz = 1.234; // 74.04 BPM (off FFT bin grid)
    const x = Float64Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * trueHz * i) / fs));

    const { f, p } = powerSpectrum(x, fs, 2048);
    expect(f.length).toBe(1025);
    expect(p.length).toBe(1025);

    const dom = dominantFrequency(f, p, 0.7, 3.5, 0.5);
    expect(Math.abs(dom.hz - trueHz) * 60).toBeLessThan(0.5); // within 0.5 BPM
    expect(dom.power).toBeGreaterThan(0);
  });

  it('applies the 2nd-harmonic guard when f_peak/2 carries >= 50% of peak power', () => {
    const fs = 30;
    const n = 300;
    const fundamentalHz = 1.1; // 66 BPM
    // Deliberately make 2nd harmonic (2.2 Hz) slightly stronger than fundamental
    const x = Float64Array.from(
      { length: n },
      (_, i) =>
        0.85 * Math.sin((2 * Math.PI * fundamentalHz * i) / fs) +
        1.0 * Math.sin((2 * Math.PI * 2 * fundamentalHz * i) / fs),
    );

    const { f, p } = powerSpectrum(x, fs, 2048);
    const dom = dominantFrequency(f, p, 0.7, 3.5, 0.5);
    expect(dom.hz).toBeCloseTo(fundamentalHz, 2);
  });

  it('corrects the guard for what the filters removed', () => {
    const fs = 30;
    const wave = (slow: number) =>
      Float64Array.from(
        { length: 300 },
        (_, i) =>
          slow * Math.sin((2 * Math.PI * 0.7 * i) / fs) + Math.sin((2 * Math.PI * 1.4 * i) / fs),
      );
    const gain = (hz: number) => (hz < 1 ? 0.25 : 1);
    const find = (slow: number, g?: (hz: number) => number) => {
      const { f, p } = powerSpectrum(wave(slow), fs, 2048);
      return dominantFrequency(f, p, 0.5, 3.5, 1, g).hz;
    };
    expect(find(0.3)).toBeCloseTo(1.4, 2); // looks like a weak disturbance
    expect(find(0.3, gain)).toBeCloseTo(0.7, 2); // but was 1.2 times as strong before
    expect(find(0.2, gain)).toBeCloseTo(1.4, 2);
  });

  it('handles empty / zero / out-of-band edge cases', () => {
    expect(powerSpectrum(new Float64Array(0), 30, 64)).toEqual({
      f: new Float64Array(0),
      p: new Float64Array(0),
    });
    expect(() => powerSpectrum(new Float64Array([1, 2]), 0, 64)).toThrow(RangeError);
    expect(dominantFrequency(new Float64Array(0), new Float64Array(0), 0.7, 3.5)).toEqual({
      hz: 0,
      power: 0,
    });
    const zeros = new Float64Array(64);
    const spec = powerSpectrum(zeros, 30, 64);
    const domZero = dominantFrequency(spec.f, spec.p, 0.7, 3.5);
    expect(domZero.power).toBe(0);
    // Band with no bins
    expect(dominantFrequency(spec.f, spec.p, 100, 200)).toEqual({ hz: 0, power: 0 });
  });
});
