import { describe, expect, it } from 'vitest';
import {
  butterworthBandpassH,
  butterworthHighpassH,
  butterworthLowpassH,
} from '@core/dsp/butterworth';
import { applyFrequencyFilter, reflectPad } from '@core/dsp/freqFilter';

describe('Butterworth frequency-domain transfer functions (T3.6, G&W Ch. 4)', () => {
  it('evaluates |H| = 0.5 at cut-offs, 0 at DC for HP/BP, and ~1 in the passband', () => {
    const f = new Float64Array([-3.5, -0.7, 0, 0.1, 0.7, 1.5, 3.5, 10]);
    const hLp = butterworthLowpassH(f, 3.5, 2);
    const hHp = butterworthHighpassH(f, 0.7, 2);
    const hBp = butterworthBandpassH(f, 0.7, 3.5, 2);

    // G&W convention: H_LP(f_H) = 0.5 and H_HP(f_L) = 0.5
    expect(hLp[0]).toBeCloseTo(0.5, 12);
    expect(hLp[6]).toBeCloseTo(0.5, 12);
    expect(hLp[2]).toBeCloseTo(1.0, 12); // DC

    expect(hHp[2]).toBe(0); // DC = 0
    expect(hHp[1]).toBeCloseTo(0.5, 12);
    expect(hHp[4]).toBeCloseTo(0.5, 12);

    // Passband center (1.5 Hz) near 1
    expect(hBp[5]).toBeGreaterThan(0.92);
    // Stopbands strongly attenuated
    expect(hBp[2]).toBe(0);
    expect(hBp[3]).toBeLessThan(0.001); // 0.1 Hz
    expect(hBp[7]).toBeLessThan(0.02); // 10 Hz
  });

  it('validates parameters', () => {
    const f = new Float64Array([1]);
    expect(() => butterworthLowpassH(f, 0, 2)).toThrow(RangeError);
    expect(() => butterworthLowpassH(f, 3, 0)).toThrow(RangeError);
    expect(() => butterworthHighpassH(f, -1, 2)).toThrow(RangeError);
    expect(() => butterworthHighpassH(f, 1, -2)).toThrow(RangeError);
    expect(() => butterworthBandpassH(f, 3.5, 0.7, 2)).toThrow(RangeError);
  });
});

describe('applyFrequencyFilter & reflectPad (T3.7)', () => {
  it('mirrors endpoints without duplicating the boundary sample', () => {
    const x = new Float64Array([10, 20, 30, 40, 50]);
    expect(Array.from(reflectPad(x, 2))).toEqual([30, 20, 10, 20, 30, 40, 50, 40, 30]);
    expect(Array.from(reflectPad(x, 0))).toEqual([10, 20, 30, 40, 50]);
    expect(reflectPad(new Float64Array(0), 2).length).toBe(0);
  });

  it('passes an in-band wave with zero phase shift, no wraparound artefacts, and suppresses stopbands', () => {
    const fs = 30;
    const n = 300; // 10 s
    const wave = new Float64Array(n);
    const mixed = new Float64Array(n);

    // Cosine has zero slope at both ends so reflection padding is exact at boundaries
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      const inBand = Math.cos(2 * Math.PI * 1.5 * t);
      const lowDrift = 2.0 * Math.sin(2 * Math.PI * 0.1 * t);
      const highNoise = 1.5 * Math.sin(2 * Math.PI * 9.0 * t);
      wave[i] = inBand;
      mixed[i] = inBand + lowDrift + highNoise;
    }

    const H = (f: Float64Array) => butterworthBandpassH(f, 0.7, 3.5, 2);
    const gain = butterworthBandpassH(new Float64Array([1.5]), 0.7, 3.5, 2)[0] ?? 1;
    const outWave = applyFrequencyFilter(wave, fs, H, 30);
    const outMixed = applyFrequencyFilter(mixed, fs, H, 30);

    // Zero phase shift check via cross-correlation at lag 0 vs lags +-1
    let corr0 = 0;
    let corrPlus = 0;
    let corrMinus = 0;
    for (let i = 10; i < n - 10; i++) {
      corr0 += (wave[i] ?? 0) * (outWave[i] ?? 0);
      corrPlus += (wave[i] ?? 0) * (outWave[i + 1] ?? 0);
      corrMinus += (wave[i] ?? 0) * (outWave[i - 1] ?? 0);
    }
    expect(corr0).toBeGreaterThan(corrPlus);
    expect(corr0).toBeGreaterThan(corrMinus);

    // No wraparound artefacts at the window edges: reflection + zero padding keeps edge error
    // well below unpadded circular filtering (even on a half-cycle discontinuity)
    for (let i = 0; i < 10; i++) {
      expect(Math.abs((outWave[i] ?? 0) - gain * (wave[i] ?? 0))).toBeLessThan(0.15);
      expect(Math.abs((outWave[n - 1 - i] ?? 0) - gain * (wave[n - 1 - i] ?? 0))).toBeLessThan(
        0.15,
      );
    }

    // Explicitly check wraparound reduction on a signal with a large start-to-end jump
    const halfCycle = Float64Array.from({ length: 300 }, (_, i) =>
      Math.cos((2 * Math.PI * 1.55 * i) / fs),
    );
    const gainHalf = butterworthBandpassH(new Float64Array([1.55]), 0.7, 3.5, 2)[0] ?? 1;
    const paddedOut = applyFrequencyFilter(halfCycle, fs, H, 30);
    const unpaddedOut = applyFrequencyFilter(halfCycle, fs, H, 0);
    const edgeErrPadded = Math.abs((paddedOut[0] ?? 0) - gainHalf * (halfCycle[0] ?? 0));
    const edgeErrUnpadded = Math.abs((unpaddedOut[0] ?? 0) - gainHalf * (halfCycle[0] ?? 0));
    expect(edgeErrPadded).toBeLessThan(edgeErrUnpadded);

    // Out-of-band 0.1 Hz & 9 Hz components are strongly attenuated in the interior
    let errSq = 0;
    let refSq = 0;
    for (let i = 30; i < n - 30; i++) {
      const d = (outMixed[i] ?? 0) - (outWave[i] ?? 0);
      errSq += d * d;
      refSq += (outWave[i] ?? 0) * (outWave[i] ?? 0);
    }
    expect(Math.sqrt(errSq / refSq)).toBeLessThan(0.08);
  });

  it('handles empty signal and invalid fsHz', () => {
    const H = (f: Float64Array) => butterworthBandpassH(f, 0.7, 3.5, 2);
    expect(applyFrequencyFilter(new Float64Array(0), 30, H, 10).length).toBe(0);
    expect(() => applyFrequencyFilter(new Float64Array([1, 2]), 0, H, 1)).toThrow(RangeError);
  });
});
