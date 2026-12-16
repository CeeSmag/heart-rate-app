import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraFrameSource } from '@services/frameSource/CameraFrameSource';
import type { FrameSample } from '@core/types';
import { stubCameras, type FakeTrackOptions } from './fakes';

interface FrameMeta {
  mediaTime: number;
  captureTime?: number;
}
type FrameCallback = (now: number, meta: FrameMeta) => void;

/** <video> whose frames are pushed by the test. */
function fakeVideo() {
  const pending = new Map<number, FrameCallback>();
  let nextId = 1;
  return {
    pending,
    srcObject: null as MediaStream | null,
    videoWidth: 320,
    videoHeight: 240,
    currentTime: 0,
    play: vi.fn(async () => {}),
    requestVideoFrameCallback: vi.fn((cb: FrameCallback) => {
      pending.set(nextId, cb);
      return nextId++;
    }),
    cancelVideoFrameCallback: (id: number) => pending.delete(id),
    frame(mediaTime: number, captureTime?: number, now = 0) {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((cb) => cb(now, { mediaTime, captureTime }));
    },
  };
}

const drawImage = vi.fn();
const PHONE: FakeTrackOptions = { deviceId: 'main', label: 'camera 0, facing back', torch: true };

function setup(lens: FakeTrackOptions = PHONE) {
  const cameras = stubCameras([lens]);
  const video = fakeVideo();
  const source = new CameraFrameSource(video as unknown as HTMLVideoElement);
  const samples: FrameSample[] = [];
  return { ...cameras, video, source, samples, onSample: (s: FrameSample) => samples.push(s) };
}

beforeEach(() => {
  drawImage.mockClear();
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([180, 40, 20, 255], i);
  const ctx = { drawImage, getImageData: () => ({ data: pixels }) };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('CameraFrameSource (T4.6)', () => {
  it('takes a picture only while the camera is open (T7.18)', async () => {
    const { source, video, onSample } = setup();
    expect(source.takePicture()).toBeNull();
    await source.start(onSample);
    expect(source.takePicture()).toMatchObject({
      full: { width: 320, height: 240 },
      region: { x: 80, y: 60, w: 160, h: 120 },
      shrunk: { width: 64, height: 64 },
    });
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 320, 240);
    expect(drawImage).toHaveBeenLastCalledWith(video, 80, 60, 160, 120, 0, 0, 64, 64);
    await source.stop();
    expect(source.takePicture()).toBeNull();
  });

  it('turns the torch on and reduces the center of each new frame', async () => {
    const { source, video, samples, onSample, opened } = setup();
    const info = await source.start(onSample);
    expect(info).toEqual({
      width: 320,
      height: 240,
      torch: 'on',
      nominalFps: 30,
      deviceLabel: 'camera 0, facing back',
    });
    expect(opened[0]?.getSettings()).toMatchObject({ torch: true });

    video.frame(0.5); // only picks the clock
    video.frame(1);
    video.frame(1); // same frame presented twice
    video.frame(1.5);
    expect(samples).toEqual([
      { t: 1000, r: 180, g: 40, b: 20, rStd: 0, clipRatio: 0 },
      { t: 1500, r: 180, g: 40, b: 20, rStd: 0, clipRatio: 0 },
    ]);
    expect(drawImage).toHaveBeenLastCalledWith(video, 80, 60, 160, 120, 0, 0, 64, 64);
  });

  // WebKit (every iPhone browser) leaves mediaTime at 0 for camera streams.
  it('reads every frame on iPhones, timed by capture time', async () => {
    const { source, video, samples, onSample } = setup();
    await source.start(onSample);
    for (const t of [5000, 5033, 5067, 5100]) video.frame(0, t, t + 40);
    expect(samples.map((s) => s.t)).toEqual([5033, 5067, 5100]);
  });

  it('uses the callback time when frames carry no usable time at all', async () => {
    const { source, video, samples, onSample } = setup();
    await source.start(onSample);
    for (const now of [100, 133, 167]) video.frame(0, undefined, now);
    expect(samples.map((s) => s.t)).toEqual([133, 167]);
  });

  it('stays on one clock for the whole session', async () => {
    const { source, video, samples, onSample } = setup();
    await source.start(onSample);
    video.frame(0, 9000, 9040);
    video.frame(0.033, 9033, 9073);
    video.frame(0.033, 9067, 9107); // repeated frame
    video.frame(0.067, 9067, 9107);
    expect(samples.map((s) => s.t)).toEqual([33, 67]);
  });

  it('falls back to requestAnimationFrame and skips repeated frames', async () => {
    const { source, video, samples, onSample } = setup();
    let tick: FrameRequestCallback = () => {};
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => ((tick = cb), 7));
    vi.stubGlobal('cancelAnimationFrame', cancel);
    Object.assign(video, { requestVideoFrameCallback: undefined });
    await source.start(onSample);
    for (const [now, currentTime] of [
      [100, 0.1],
      [116, 0.1],
      [133, 0.2],
    ] as const) {
      video.currentTime = currentTime;
      tick(now);
    }
    expect(samples.map((s) => s.t)).toEqual([100, 133]);
    await source.stop();
    expect(cancel).toHaveBeenCalledWith(7);
  });

  it('keeps reading frames after a callback throws', async () => {
    const { source, video } = setup();
    const onSample = vi.fn(() => {
      throw new Error('consumer bug');
    });
    await source.start(onSample);
    video.frame(0);
    expect(() => video.frame(1)).toThrow('consumer bug');
    expect(() => video.frame(2)).toThrow('consumer bug');
    expect(onSample).toHaveBeenCalledTimes(2);
  });

  it('turns the torch off, then releases the camera, on stop', async () => {
    const { source, video, samples, onSample, opened } = setup();
    await source.start(onSample);
    await Promise.all([source.stop(), source.stop()]);
    await source.stop();
    video.frame(0);
    const track = opened[0];
    expect(track?.getSettings()).toMatchObject({ torch: false });
    expect(track?.readyState).toBe('ended');
    expect(track?.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
    video.frame(1);
    expect(samples).toHaveLength(0);
  });

  it('releases the camera even if the torch never answers', async () => {
    const { source, onSample, opened } = setup();
    await source.start(onSample);
    vi.useFakeTimers();
    opened[0]?.applyConstraints.mockReturnValueOnce(new Promise(() => {}));
    const stopped = source.stop();
    await vi.advanceTimersByTimeAsync(300);
    await stopped;
    expect(opened[0]?.readyState).toBe('ended');
  });

  it('never leaves the camera open when stopped at any point while starting', async () => {
    for (let ticks = 0; ticks < 25; ticks++) {
      const { source, video, onSample, opened } = setup();
      const started = source.start(onSample).then(
        () => 'started',
        (e: DOMException) => e.name,
      );
      for (let i = 0; i < ticks; i++) await Promise.resolve();
      await source.stop();
      expect(['started', 'AbortError']).toContain(await started);
      expect(opened.filter((t) => t.readyState === 'live')).toEqual([]);
      expect(opened.filter((t) => t.getSettings().torch)).toEqual([]);
      expect(video.pending.size).toBe(0);
    }
  });

  it('can be started again', async () => {
    const { source, video, samples, onSample, opened } = setup();
    await source.start(onSample);
    await source.start(onSample);
    expect(opened.map((t) => t.readyState)).toEqual(['ended', 'live']);
    video.frame(0);
    video.frame(1);
    expect(samples).toHaveLength(1);
  });

  it('works without a torch', async () => {
    const { source, onSample } = setup({ ...PHONE, torch: false });
    expect((await source.start(onSample)).torch).toBe('unsupported');
  });

  it('releases the camera when the preview cannot play', async () => {
    const { source, video, onSample, opened } = setup();
    video.play.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'));
    await expect(source.start(onSample)).rejects.toMatchObject({ code: 'E_PERMISSION' });
    expect(opened[0]?.readyState).toBe('ended');
  });

  it('locks settings only while running', async () => {
    const { source, onSample } = setup({
      ...PHONE,
      capabilities: { exposureMode: ['manual'] },
    });
    expect(await source.lockSettings()).toBe(false);
    await source.start(onSample);
    expect(await source.lockSettings()).toBe(true);
  });
});
