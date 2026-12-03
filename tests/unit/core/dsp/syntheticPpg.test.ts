import { describe, expect, it } from 'vitest';
import { generateSyntheticPpg } from '@core/dsp/syntheticPpg';

describe('generateSyntheticPpg', () => {
  it('is deterministic for a fixed seed and produces aligned arrays', () => {
    const a = generateSyntheticPpg({ hrBpm: 72, durationSec: 10, fsHz: 30, snrDb: 15, seed: 7 });
    const b = generateSyntheticPpg({ hrBpm: 72, durationSec: 10, fsHz: 30, snrDb: 15, seed: 7 });

    expect(a.samples.length).toBe(300);
    expect(a.t.length).toBe(a.samples.length);
    expect(Array.from(a.r)).toEqual(Array.from(b.r));
    expect(Array.from(a.t)).toEqual(Array.from(b.t));
  });

  it('supports jitter, dropped frames, drift, motion spikes, clipping, and time-varying HR', () => {
    const res = generateSyntheticPpg({
      hrBpm: (tSec) => 60 + 2 * tSec,
      durationSec: 10,
      fsHz: 30,
      dcLevel: 250,
      driftPerSec: 1.5,
      noiseStd: 0.4,
      jitterMs: 5,
      dropRate: 0.1,
      motionSpikes: [{ tSec: 4, widthSec: 0.2, amplitude: 25 }],
      seed: 99,
    });

    expect(res.samples.length).toBeLessThan(300);
    expect(res.samples.length).toBeGreaterThan(200);
    // Monotonic timestamps despite jitter
    for (let i = 1; i < res.t.length; i++) {
      expect(res.t[i]).toBeGreaterThan(res.t[i - 1] ?? -1);
    }
    // Red channel clamped at 255 and clipRatio rises
    let maxR = 0;
    let maxClip = 0;
    for (let i = 0; i < res.r.length; i++) {
      maxR = Math.max(maxR, res.r[i] ?? 0);
      maxClip = Math.max(maxClip, res.clipRatio[i] ?? 0);
    }
    expect(maxR).toBeLessThanOrEqual(255);
    expect(maxClip).toBeGreaterThan(0.5);
  });
});
