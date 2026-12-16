import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveRecording, type Recording } from '@services/devRecorder';

const recording = (): Recording => ({
  samples: [],
  source: { width: 240, height: 320, torch: 'on', deviceLabel: 'Back Camera' },
  app: { end: 'cancelled', detail: '', bpm: null, confidence: '', sqi: null },
});
const reply = (ok: boolean) => ({
  ok,
  status: ok ? 201 : 500,
  json: () => Promise.resolve(ok ? { id: 'a' } : { error: 'disk full' }),
});

describe('saveRecording', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stores the same recording only once', async () => {
    const fetch = vi.fn(() => Promise.resolve(reply(true)));
    vi.stubGlobal('fetch', fetch);
    const one = recording();
    expect(await Promise.all([saveRecording(one), saveRecording(one)])).toEqual(['a', 'a']);
    await saveRecording(recording());
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('can be repeated after a failure', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(false)).mockResolvedValue(reply(true));
    vi.stubGlobal('fetch', fetch);
    const one = recording();
    await expect(saveRecording(one)).rejects.toThrow('disk full');
    expect(await saveRecording(one)).toBe('a');
  });
});
