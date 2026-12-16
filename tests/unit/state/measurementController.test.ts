import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultConfig } from '@core/config';
import { generateSyntheticPpg } from '@core/dsp/index';
import { explainMeasurement } from '@core/pipeline/explain';
import type { FrameSample, FrameSource, SourceInfo } from '@core/types';
import { PermissionDeniedError } from '@services/errors';
import {
  MeasurementController,
  type ControllerOptions,
  type FinishedSession,
} from '@state/measurementController';

const INFO: SourceInfo = { width: 320, height: 240, torch: 'on' };
const FRAME_MS = 1000 / 30;
const { calibrationSec, measurementSec } = defaultConfig.timing;
const { samples: pulse } = generateSyntheticPpg({ hrBpm: 72, durationSec: 120, snrDb: 20 });

/** Camera that delivers frames in (fake) real time, and knows whether its torch is on. */
class FakeCamera implements FrameSource {
  readonly kind = 'camera';
  torchOn = false;
  open = false;
  finger = true;
  frozen = false;
  frameMs = FRAME_MS;
  /** Set to make start() wait, like a permission prompt. */
  gate: Promise<void> = Promise.resolve();
  stop = vi.fn(async () => {
    clearInterval(this.timer);
    this.stopped = true;
    await new Promise((resolve) => setTimeout(resolve, 50)); // the torch takes a moment
    this.torchOn = false;
    this.open = false;
  });
  private timer: ReturnType<typeof setInterval> | undefined;
  private stopped = false;

  async start(onSample: (s: FrameSample) => void): Promise<SourceInfo> {
    await this.gate;
    if (this.stopped) throw new DOMException('cancelled', 'AbortError');
    this.open = true;
    this.torchOn = true;
    let t = 0;
    this.timer = setInterval(() => {
      t += this.frameMs;
      const s = pulse[Math.round(t / FRAME_MS)];
      if (!s || this.frozen) return;
      onSample({ ...s, t, ...(this.finger ? {} : { r: 10, g: 9, b: 8 }) });
    }, this.frameMs);
    return INFO;
  }
}

const page = new EventTarget() as EventTarget & { visibilityState: string };
const win = new EventTarget();
const letSleep = vi.fn(async () => {});

let controller: MeasurementController;
let camera: FakeCamera;
let ended: FinishedSession[];

function create(options: ControllerOptions = {}) {
  controller = new MeasurementController({
    keepScreenOn: async () => letSleep,
    onSessionEnd: (s) => ended.push(s),
    ...options,
  });
  camera = new FakeCamera();
}

const seconds = (s: number) => vi.advanceTimersByTimeAsync(s * 1000);
const stateName = () => controller.state.value.name;

async function startUntil(name: string, limitSec = 40) {
  controller.start(camera);
  for (let i = 0; i < limitSec * 10 && stateName() !== name; i++) await seconds(0.1);
  expect(stateName()).toBe(name);
}

function expectReleased(source = camera) {
  expect(source).toMatchObject({ torchOn: false, open: false });
  expect(letSleep).toHaveBeenCalled();
}

beforeEach(() => {
  vi.useFakeTimers();
  letSleep.mockClear();
  ended = [];
  page.visibilityState = 'visible';
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', win);
  create();
});
afterEach(async () => {
  controller.dispose();
  await seconds(1);
  expect(vi.getTimerCount()).toBe(0); // nothing may keep running, whatever the test did
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('MeasurementController (T6.3)', () => {
  it('goes from start to result by itself and turns the torch off', async () => {
    const seen: string[] = [];
    const unsubscribe = controller.state.subscribe((s) => void seen.push(s.name));
    controller.start(camera);
    await seconds(calibrationSec + measurementSec + 2);
    unsubscribe();
    expect(seen).toEqual([
      'idle',
      'requesting',
      'waitingFinger',
      'calibrating',
      'measuring',
      'finalizing',
      'result',
    ]);
    expect(controller.state.value).toMatchObject({ result: { bpm: 72, confidence: 'high' } });
    expectReleased();
    expect(controller.update.value).toBeNull();
  });

  it('never claims high confidence without the flash (T9.9)', async () => {
    const start = camera.start.bind(camera);
    camera.start = async (onSample) => ({ ...(await start(onSample)), torch: 'unsupported' });
    await startUntil('result');
    expect(controller.state.value).toMatchObject({ result: { bpm: 72, confidence: 'medium' } });
  });

  it('shows live values and progress while measuring', async () => {
    await startUntil('measuring');
    expect(controller.info.value).toEqual(INFO);
    expect(controller.progress.value).toBeLessThan(0.02);
    await seconds(measurementSec / 2);
    expect(controller.progress.value).toBeCloseTo(0.5, 1);
    expect(controller.update.value?.latest?.bpm).toBeCloseTo(72, 0);
    expect(controller.sample.value?.r).toBeGreaterThan(100);
  });

  it('starts over when the finger is lifted (T6.6)', async () => {
    await startUntil('measuring');
    await seconds(10);
    camera.finger = false;
    await seconds(1);
    expect(stateName()).toBe('waitingFinger');
    expect(controller.progress.value).toBe(0);
    camera.finger = true;
    await seconds(1);
    expect(stateName()).toBe('calibrating');
    await seconds(calibrationSec + measurementSec);
    expect(controller.state.value).toMatchObject({ name: 'result', result: { bpm: 72 } });
  });

  it('hands over each result once, and nothing else', async () => {
    const onResult = vi.fn();
    create({ onResult });
    await startUntil('measuring');
    controller.cancel();
    await seconds(0.1);
    expect(onResult).not.toHaveBeenCalled();
    camera = new FakeCamera();
    await startUntil('result');
    controller.close();
    expect(onResult).toHaveBeenCalledOnce();
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({ bpm: 72 }), INFO);
  });

  it('can measure again right after a result', async () => {
    await startUntil('result');
    const first = camera;
    camera = new FakeCamera();
    await startUntil('result');
    await seconds(0.1);
    expectReleased(first);
    expectReleased();
    expect(ended).toHaveLength(2);
  });

  it('waits for the previous camera before opening the next', async () => {
    await startUntil('measuring');
    controller.cancel();
    expect(stateName()).toBe('stopping');
    const next = new FakeCamera();
    controller.start(next);
    expect(stateName()).toBe('stopping'); // too early, ignored
    await seconds(0.1);
    expect(stateName()).toBe('idle');
    controller.start(next);
    await seconds(1);
    expect(camera.open).toBe(false);
    expect(next.open).toBe(true);
  });

  it('is not disturbed by a late frame from the previous camera', async () => {
    let lateFrame = () => {};
    const start = camera.start.bind(camera);
    camera.start = (onSample) => {
      lateFrame = () => onSample({ ...pulse[0]!, t: 99_999 });
      return start(onSample);
    };
    await startUntil('measuring');
    controller.cancel();
    lateFrame();
    await seconds(0.1);
    camera = new FakeCamera();
    camera.gate = new Promise(() => {}); // permission prompt left open
    controller.start(camera);
    await seconds(10);
    expect(stateName()).toBe('requesting');
  });

  it('ignores start while running', async () => {
    await startUntil('measuring');
    const second = new FakeCamera();
    controller.start(second);
    await seconds(1);
    expect(second.open).toBe(false);
    expect(stateName()).toBe('measuring');
  });

  it('reports how each session ended, with its samples', async () => {
    await startUntil('measuring');
    controller.cancel();
    await seconds(0.1);
    expect(ended).toHaveLength(1);
    expect(ended[0]).toMatchObject({ source: 'camera', info: INFO, end: { name: 'idle' } });
    expect(ended[0]?.samples.length).toBeGreaterThan(90);
  });

  it('keeps the signal of the latest measurement until the next one (T7.17)', async () => {
    await startUntil('result');
    expect(controller.finished.value).toMatchObject({ analyzed: true, end: { name: 'result' } });
    expect(explainMeasurement(controller.finished.value?.samples ?? [])?.outcome).toMatchObject({
      result: { bpm: 72 },
    });
    controller.close();
    expect(controller.finished.value).not.toBeNull();

    camera = new FakeCamera();
    await startUntil('calibrating');
    expect(controller.finished.value).toBeNull();
    controller.cancel();
    await seconds(0.1);
    expect(controller.finished.value).toMatchObject({ analyzed: false });
  });

  it('keeps one picture from the start of the measurement (T7.18)', async () => {
    const picture = {
      full: { width: 1, height: 1, pixels: new Uint8ClampedArray(4) },
      region: { x: 0, y: 0, w: 1, h: 1 },
      shrunk: { width: 1, height: 1, pixels: new Uint8ClampedArray(4) },
    };
    const takePicture = vi.fn(() => picture);
    Object.assign(camera, { takePicture });
    await startUntil('calibrating');
    expect(takePicture).not.toHaveBeenCalled();
    for (let i = 0; i < 400 && stateName() !== 'result'; i++) await seconds(0.1);
    expect(takePicture).toHaveBeenCalledOnce();
    expect(controller.finished.value?.picture).toBe(picture);
  });

  it('measures also if the picture cannot be taken', async () => {
    Object.assign(camera, {
      takePicture: () => {
        throw new Error('no canvas');
      },
    });
    await startUntil('result');
    expect(controller.finished.value?.picture).toBeNull();
  });

  it('returns to idle on close', async () => {
    await startUntil('result');
    controller.close();
    expect(stateName()).toBe('idle');
  });
});

describe('cleanup: torch off and camera released (T6.4, T6.5)', () => {
  const hide = () => {
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
  };

  it.each<[string, () => void]>([
    ['cancel', () => controller.cancel()],
    ['a hidden tab', hide],
    ['leaving the page', () => void win.dispatchEvent(new Event('pagehide'))],
    ['dispose', () => controller.dispose()],
  ])('on %s, in every active state', async (_name, interrupt) => {
    for (const state of ['waitingFinger', 'calibrating', 'measuring']) {
      create();
      camera.finger = state !== 'waitingFinger';
      await startUntil(state);
      expect(camera.torchOn).toBe(true);
      interrupt();
      await seconds(0.1);
      expect(stateName()).toBe('idle');
      expectReleased();
      controller.dispose();
    }
  });

  it('when cancelled while the permission prompt is open', async () => {
    let allow = () => {};
    camera.gate = new Promise((resolve) => (allow = resolve));
    controller.start(camera);
    await seconds(5);
    expect(stateName()).toBe('requesting');
    controller.cancel();
    await seconds(0.1);
    allow();
    await seconds(1);
    expect(stateName()).toBe('idle');
    expectReleased();
    expect(ended).toEqual([]);
  });

  it('when the camera is refused', async () => {
    const error = new PermissionDeniedError('no');
    camera.start = () => Promise.reject(error);
    await startUntil('error');
    expect(controller.state.value).toEqual({ name: 'error', error });
    expect(camera.stop).toHaveBeenCalled();
    expect(letSleep).toHaveBeenCalled();
  });

  it('when no finger is found in time', async () => {
    camera.finger = false;
    controller.start(camera);
    await seconds(defaultConfig.ui.fingerTimeoutSec - 1);
    expect(stateName()).toBe('waitingFinger');
    await seconds(2);
    expect(controller.state.value).toMatchObject({ error: { code: 'E_NO_FINGER' } });
    expectReleased();
  });

  it('when the finger keeps slipping until the session limit', async () => {
    controller.start(camera);
    for (let t = 0; t < defaultConfig.ui.maxSessionSec + 1; t += 10) {
      camera.finger = true;
      await seconds(8);
      camera.finger = false;
      await seconds(2);
    }
    expect(controller.state.value).toEqual({ name: 'retry', reason: 'insufficient-data' });
    expectReleased();
  });

  it('when the camera freezes', async () => {
    await startUntil('measuring');
    camera.frozen = true;
    await seconds(3.5);
    expect(controller.state.value).toMatchObject({ error: { code: 'E_IN_USE' } });
    expectReleased();
  });

  it('when the camera is too slow to measure', async () => {
    camera.frameMs = 100;
    await startUntil('error');
    await seconds(0.1);
    expect(controller.state.value).toMatchObject({ error: { code: 'E_LOW_FPS' } });
    expectReleased();
  });

  it('when the worker crashes or never answers', async () => {
    let crash = () => {};
    const broken = { push: () => {}, finalize: () => new Promise<never>(() => {}), close: vi.fn() };
    create({
      createClient: ({ onUpdate, onError }) => {
        crash = () => onError(new PermissionDeniedError('crash') as never);
        const base = { finger: { present: true }, fps: 30, waveformTail: new Float32Array(0) };
        setTimeout(() => onUpdate({ ...base, fingerSec: 1 }), 500);
        setTimeout(() => onUpdate({ ...base, fingerSec: 23 }), 2000);
        return broken;
      },
    });
    await startUntil('calibrating');
    crash();
    expect(stateName()).toBe('error');
    await seconds(0.1);
    expectReleased();

    camera = new FakeCamera();
    await startUntil('finalizing');
    await seconds(6);
    expect(controller.state.value).toMatchObject({ error: { code: 'E_WORKER' } });
    expectReleased();
    expect(broken.close).toHaveBeenCalledTimes(2);
  });
});
