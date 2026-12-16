import { describe, expect, it } from 'vitest';
import { defaultConfig } from '@core/config';
import {
  butterworthBandpassH,
  butterworthHighpassH,
  butterworthLowpassH,
  filterInFrequencyDomain,
  interpolateLinearly,
  mean,
  negativeAndScale,
  powerSpectrum,
  std,
  unsharpMask,
} from '@core/imageProcessing/index';
import {
  computeQuality,
  dominantFrequency,
  findPeaks,
  hrFromPeaks,
  refinePeaks,
} from '@core/dsp/index';
import butterGolden from '@tests/fixtures/golden/butterworth_vectors.json';
import pipelineGolden from '@tests/fixtures/golden/pipeline_stages.json';
import { conditioningGain } from '@core/pipeline/analyzeWindow';

function maxAbsDiff(actual: Float64Array, expected: number[]): number {
  expect(actual.length).toBe(expected.length);
  let maxErr = 0;
  for (let i = 0; i < actual.length; i++) {
    const d = Math.abs((actual[i] ?? 0) - (expected[i] ?? 0));
    if (d > maxErr) maxErr = d;
  }
  return maxErr;
}

describe('Golden tests against Python reference_dsp.py (T3.13)', () => {
  it('matches Butterworth transfer functions and filtered passband sine within 1e-10', () => {
    const freqs = Float64Array.from(butterGolden.freqs);
    const hLp = butterworthLowpassH(freqs, butterGolden.highHz, butterGolden.order);
    const hHp = butterworthHighpassH(freqs, butterGolden.lowHz, butterGolden.order);
    const hBp = butterworthBandpassH(
      freqs,
      butterGolden.lowHz,
      butterGolden.highHz,
      butterGolden.order,
    );

    expect(maxAbsDiff(hLp, butterGolden.hLp)).toBeLessThan(1e-12);
    expect(maxAbsDiff(hHp, butterGolden.hHp)).toBeLessThan(1e-12);
    expect(maxAbsDiff(hBp, butterGolden.hBp)).toBeLessThan(1e-12);

    const sineIn = Float64Array.from(butterGolden.sineTest.input);
    const sineOut = filterInFrequencyDomain(
      sineIn,
      butterGolden.sineTest.fsHz,
      (f) => butterworthBandpassH(f, butterGolden.lowHz, butterGolden.highHz, butterGolden.order),
      butterGolden.sineTest.padSamples,
    );
    expect(maxAbsDiff(sineOut, butterGolden.sineTest.output)).toBeLessThan(1e-10);
  });

  for (const win of pipelineGolden.windows) {
    it(`matches every DSP stage for window ${win.name}`, () => {
      const cfg = defaultConfig;
      const t = Float64Array.from(win.input.t);
      const r = Float64Array.from(win.input.r);
      const clip = Float64Array.from(win.input.clipRatio);

      // 1. Resample
      const resampled = interpolateLinearly(t, r, cfg.signal.resampleHz);
      expect(resampled.fps).toBeCloseTo(win.expected.fps, 9);
      expect(resampled.maxGapMs).toBeCloseTo(win.expected.maxGapMs, 9);
      expect(maxAbsDiff(resampled.t, win.expected.tUniform)).toBeLessThan(1e-9);
      expect(maxAbsDiff(resampled.x, win.expected.rUniform)).toBeLessThan(1e-9);

      // 2. Normalize
      const normalized = negativeAndScale(resampled.x);
      expect(maxAbsDiff(normalized, win.expected.normalized)).toBeLessThan(1e-12);

      // 3. Detrend
      const detrendWin = Math.round(cfg.signal.detrendSec * cfg.signal.resampleHz);
      const detrended = unsharpMask(normalized, detrendWin);
      expect(maxAbsDiff(detrended, win.expected.detrended)).toBeLessThan(1e-12);

      // 4. Frequency-domain Butterworth bandpass
      const padSamples = Math.round(cfg.bandpass.padSec * cfg.signal.resampleHz);
      const filtered = filterInFrequencyDomain(
        detrended,
        cfg.signal.resampleHz,
        (f) => butterworthBandpassH(f, cfg.bandpass.lowHz, cfg.bandpass.highHz, cfg.bandpass.order),
        padSamples,
      );
      expect(maxAbsDiff(filtered, win.expected.filtered)).toBeLessThan(1e-9);

      // 5. Spectrum & dominant frequency
      const { f, p } = powerSpectrum(filtered, cfg.signal.resampleHz, cfg.spectrum.nfft);
      const keepLen = win.expected.spectrumF.length;
      expect(maxAbsDiff(f.subarray(0, keepLen), win.expected.spectrumF)).toBeLessThan(1e-12);
      expect(maxAbsDiff(p.subarray(0, keepLen), win.expected.spectrumP)).toBeLessThan(1e-9);

      const dom = dominantFrequency(
        f,
        p,
        cfg.bandpass.lowHz,
        cfg.bandpass.highHz,
        cfg.spectrum.harmonicRatio,
        conditioningGain,
      );
      expect(dom.hz).toBeCloseTo(win.expected.dominantHz, 9);
      expect(dom.power).toBeCloseTo(win.expected.dominantPower, 9);
      const bpmFft = dom.hz * 60;
      expect(Math.abs(bpmFft - win.expected.bpmFft)).toBeLessThan(1e-6);

      // 6. Peaks & peak HR
      const minDistance = Math.round(cfg.peaks.minDistanceSec * cfg.signal.resampleHz);
      const minProminence = cfg.peaks.minProminenceStd * std(filtered);
      const peaks = findPeaks(filtered, { minDistance, minProminence });
      expect(Array.from(peaks)).toEqual(win.expected.peaks);

      const bpmPeaks = hrFromPeaks(
        refinePeaks(filtered, peaks),
        cfg.signal.resampleHz,
        cfg.peaks.minPeaks,
      );
      if (win.expected.bpmPeaks === null) {
        expect(bpmPeaks).toBeNull();
      } else {
        expect(bpmPeaks).not.toBeNull();
        expect(Math.abs((bpmPeaks ?? 0) - win.expected.bpmPeaks)).toBeLessThan(1e-9);
      }

      // 7. SQI
      const quality = computeQuality({
        f,
        p,
        dominantHz: dom.hz,
        bpmFft,
        bpmPeaks,
        rawNormalized: normalized,
        meanClipRatio: mean(clip),
      });
      expect(quality.sqi).toBeCloseTo(win.expected.quality.sqi, 9);
      expect(quality.spectralRatio).toBeCloseTo(win.expected.quality.spectralRatio, 9);
      expect(quality.methodAgreement).toBeCloseTo(win.expected.quality.methodAgreement, 9);
      expect(quality.clipPenalty).toBeCloseTo(win.expected.quality.clipPenalty, 9);
      expect(quality.motionPenalty).toBeCloseTo(win.expected.quality.motionPenalty, 9);

      // 8. Fused window BPM
      const bpm =
        bpmPeaks === null || Math.abs(bpmFft - bpmPeaks) > cfg.fusion.maxDisagreementBpm
          ? bpmFft
          : 0.5 * (bpmFft + bpmPeaks);
      expect(Math.abs(bpm - win.expected.bpm)).toBeLessThan(0.5);
    });
  }
});
