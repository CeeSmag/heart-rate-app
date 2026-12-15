import { describe, expect, it } from 'vitest';
import { generateSyntheticPpg } from '@core/dsp/index';
import { FingerTimeoutError } from '@services/errors';
import { toRecording } from '@state/devRecording';
import type { FinishedSession } from '@state/measurementController';

const session: FinishedSession = {
  source: 'camera',
  info: { width: 240, height: 320, torch: 'on' },
  samples: generateSyntheticPpg({ hrBpm: 72, durationSec: 1 }).samples,
  analyzed: false,
  end: { name: 'idle' },
};
const none = { bpm: null, confidence: '', sqi: null };

describe('toRecording (T6.7)', () => {
  it.each<[FinishedSession['end'], object]>([
    [
      {
        name: 'result',
        result: {
          bpm: 72,
          confidence: 'high',
          sqiMean: 0.9,
          durationSec: 23,
          fpsMean: 30,
          estimates: [],
          algorithmVersion: 'test',
        },
      },
      { end: 'result', detail: '', bpm: 72, confidence: 'high', sqi: 0.9 },
    ],
    [
      { name: 'retry', reason: 'low-quality' },
      { end: 'retry', detail: 'low-quality', ...none },
    ],
    [
      { name: 'error', error: new FingerTimeoutError('x') },
      { end: 'error', detail: 'E_NO_FINGER', ...none },
    ],
    [{ name: 'idle' }, { end: 'cancelled', detail: '', ...none }],
  ])('keeps how the session ended: $name', (end, app) => {
    expect(toRecording({ ...session, end })).toEqual({
      samples: session.samples,
      source: session.info,
      app,
    });
  });

  it('skips synthetic and empty sessions', () => {
    expect(toRecording({ ...session, source: 'synthetic' })).toBeNull();
    expect(toRecording({ ...session, samples: [] })).toBeNull();
  });
});
