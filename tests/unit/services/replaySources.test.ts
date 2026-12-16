import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FrameSample } from '@core/types';
import { generateSyntheticPpg } from '@core/dsp/index';
import { FingerDetector } from '@core/pipeline/fingerDetector';
import { formatSamplesCsv, parseSamplesCsv } from '@core/samplesCsv';
import { RecordedFrameSource } from '@services/frameSource/RecordedFrameSource';
import { SyntheticFrameSource } from '@services/frameSource/SyntheticFrameSource';

const at = (t: number): FrameSample => ({ t, r: 180, g: 40, b: 20, rStd: 8, clipRatio: 0 });

describe('parseSamplesCsv', () => {
  it('reads a dataset recording', () => {
    const csv = readFileSync('datasets/synthetic/syn_01_rest_56bpm.csv', 'utf8');
    const samples = parseSamplesCsv(csv);
    expect(samples).toHaveLength(csv.trim().split('\n').length - 1);
    expect(samples[0]).toEqual({
      t: 0,
      r: 196.4599,
      g: 53.8757,
      b: 21.986,
      rStd: 8.1145,
      clipRatio: 0.04254,
    });
  });

  it('accepts reordered columns and Windows line endings', () => {
    expect(parseSamplesCsv('r,t,b,g,clipRatio,rStd\r\n1,2,3,4,5,6\r\n')).toEqual([
      { t: 2, r: 1, g: 4, b: 3, rStd: 6, clipRatio: 5 },
    ]);
  });

  it('says what is wrong with a bad file', () => {
    expect(() => parseSamplesCsv('t,r,g,b\n1,2,3,4')).toThrow('rStd, clipRatio');
    const header = 't,r,g,b,rStd,clipRatio';
    expect(() => parseSamplesCsv(`${header}\n0,1,1,1,1,1\n5,x,1,1,1,1`)).toThrow('line 3: "r"');
    expect(() => parseSamplesCsv(`${header}\n0,1,,1,1,1`)).toThrow('line 2: "g"');
    expect(() => parseSamplesCsv(`${header}\n0,1`)).toThrow('line 2: "g"');
  });
});

describe('RecordedFrameSource (T4.7)', () => {
  it('delivers everything before start() resolves in fast mode', async () => {
    const onSample = vi.fn();
    const source = new RecordedFrameSource([at(0), at(50), at(100)], 'fast');
    expect(await source.start(onSample)).toMatchObject({ torch: 'unsupported', nominalFps: 20 });
    expect(onSample.mock.calls.map(([s]) => (s as FrameSample).t)).toEqual([0, 50, 100]);
  });

  it('stops a fast replay from inside the callback', async () => {
    const source = new RecordedFrameSource([at(0), at(50), at(100)], 'fast');
    const onSample = vi.fn(() => void source.stop());
    await source.start(onSample);
    expect(onSample).toHaveBeenCalledOnce();
  });

  describe('in real time', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('keeps the recorded pace, whatever time the recording starts at', async () => {
      const onSample = vi.fn();
      await new RecordedFrameSource([at(5000), at(5050), at(5200)]).start(onSample);
      expect(onSample).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(60);
      expect(onSample).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(139);
      expect(onSample).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(2);
      expect(onSample).toHaveBeenCalledTimes(3);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('goes silent on stop and replays from the beginning on restart', async () => {
      const onSample = vi.fn();
      const source = new RecordedFrameSource([at(0), at(50), at(100)]);
      await source.start(onSample);
      await vi.advanceTimersByTimeAsync(60);
      await source.stop();
      await vi.advanceTimersByTimeAsync(500);
      expect(onSample).toHaveBeenCalledTimes(2);
      await source.start(onSample);
      await vi.advanceTimersByTimeAsync(500);
      expect(onSample).toHaveBeenCalledTimes(5);
    });

    it('stays silent when stopped right after start', async () => {
      const onSample = vi.fn();
      const source = new RecordedFrameSource([at(0), at(50)]);
      const started = source.start(onSample);
      await source.stop();
      await started;
      await vi.advanceTimersByTimeAsync(500);
      expect(onSample).not.toHaveBeenCalled();
    });
  });
});

describe('SyntheticFrameSource (T4.8)', () => {
  it('produces a signal the finger detector accepts', async () => {
    const detector = new FingerDetector();
    let count = 0;
    let present = false;
    const source = new SyntheticFrameSource({ hrBpm: 72, durationSec: 5 }, 'fast');
    const info = await source.start((s) => {
      count++;
      present = detector.push(s).present;
    });
    expect(source.kind).toBe('synthetic');
    expect(info.nominalFps).toBeCloseTo(30, 6);
    expect(count).toBe(150);
    expect(present).toBe(true);
  });
});

describe('samples CSV', () => {
  it('survives a round trip, with times starting at 0', () => {
    const { samples } = generateSyntheticPpg({ hrBpm: 72, durationSec: 1 });
    const shifted = samples.map((s) => ({ ...s, t: s.t + 5000 }));
    const read = parseSamplesCsv(formatSamplesCsv(shifted));
    expect(read).toHaveLength(samples.length);
    expect(read[0]?.t).toBe(0);
    expect(read[9]?.t).toBeCloseTo(samples[9]?.t ?? NaN, 2);
    expect(read[9]?.r).toBeCloseTo(samples[9]?.r ?? NaN, 4);
  });
});
