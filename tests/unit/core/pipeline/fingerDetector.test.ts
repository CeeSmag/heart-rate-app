import { describe, expect, it } from 'vitest';
import { defaultConfig } from '@core/config';
import {
  type ChannelStatistics,
  thresholdFinger,
  thresholdRules,
} from '@core/imageProcessing/index';
import { FingerDetector } from '@core/pipeline/fingerDetector';

const finger: ChannelStatistics = { r: 185, g: 40, b: 20, rStd: 8, clipRatio: 0.02 };
const dark: ChannelStatistics = { r: 12, g: 10, b: 9, rStd: 4, clipRatio: 0 };
const scene: ChannelStatistics = { r: 140, g: 130, b: 120, rStd: 45, clipRatio: 0.01 };
const N = defaultConfig.finger.debounceFrames;

function pushMany(d: FingerDetector, s: ChannelStatistics, count: number) {
  let status = d.push(s);
  for (let i = 1; i < count; i++) status = d.push(s);
  return status;
}

describe('detectFinger truth table (T4.2)', () => {
  it.each<[string, ChannelStatistics, ReturnType<typeof thresholdFinger>]>([
    ['lit finger', finger, { present: true }],
    ['dark', dark, { present: false, reason: 'too-dark' }],
    ['normal scene', scene, { present: false, reason: 'not-red' }],
    [
      'blown-out white scene',
      { r: 255, g: 255, b: 255, rStd: 0, clipRatio: 1 },
      { present: false, reason: 'not-red' },
    ],
    [
      'saturated finger',
      { ...finger, r: 252, clipRatio: 0.9 },
      { present: false, reason: 'saturated' },
    ],
    ['half-covered lens', { ...finger, rStd: 60 }, { present: false, reason: 'non-uniform' }],
    ['no green at all', { ...finger, g: 0 }, { present: true }],
    [
      'exactly on every limit',
      { r: 100, g: 50, b: 0, rStd: 30, clipRatio: 0.6 },
      { present: true },
    ],
  ])('%s', (_name, stats, expected) => {
    expect(thresholdFinger(stats)).toEqual(expected);
  });
});

describe('thresholdRules', () => {
  it('lists every value with its threshold', () => {
    const { minRed, minRedGreenRatio, maxClipRatio, maxRedStd } = defaultConfig.finger;
    expect(thresholdRules({ ...finger, rStd: 60 })).toEqual([
      { reason: 'too-dark', value: 185, threshold: minRed, passed: true },
      { reason: 'not-red', value: 185 / 40, threshold: minRedGreenRatio, passed: true },
      { reason: 'saturated', value: 0.02, threshold: maxClipRatio, passed: true },
      { reason: 'non-uniform', value: 60, threshold: maxRedStd, passed: false },
    ]);
  });
});

describe('FingerDetector debounce', () => {
  it('needs N consecutive frames to report a finger', () => {
    const d = new FingerDetector();
    expect(pushMany(d, finger, N - 1).present).toBe(false);
    expect(d.push(finger).present).toBe(true);
  });

  it('starts counting again after one disagreeing frame', () => {
    const d = new FingerDetector();
    pushMany(d, finger, N - 1);
    d.push(dark);
    expect(pushMany(d, finger, N - 1).present).toBe(false);
    expect(d.push(finger).present).toBe(true);
  });

  it('ignores a short dropout', () => {
    const d = new FingerDetector();
    pushMany(d, finger, N);
    expect(pushMany(d, dark, N - 1).present).toBe(true);
    expect(d.push(finger)).toEqual({ present: true });
  });

  it('reports a lifted finger even when the reason keeps changing', () => {
    const d = new FingerDetector();
    pushMany(d, finger, N);
    let status = d.push(dark);
    for (let i = 1; i < N; i++) status = d.push(i % 2 ? scene : dark);
    expect(status.present).toBe(false);
    expect(status.reason).toBeDefined();
  });

  it('changes the reason only once it is stable', () => {
    const d = new FingerDetector();
    pushMany(d, dark, N);
    expect(pushMany(d, scene, N - 1).reason).toBe('too-dark');
    expect(d.push(scene).reason).toBe('not-red');
  });

  it('forgets everything on reset', () => {
    const d = new FingerDetector();
    pushMany(d, finger, N);
    d.reset();
    expect(pushMany(d, finger, N - 1)).toEqual({ present: false });
  });
});
