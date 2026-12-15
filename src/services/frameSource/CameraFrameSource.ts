// Live camera frames reduced to FrameSamples (T4.6, IMPLEMENTATION_PLAN.md §9).
import { defaultConfig } from '@core/config';
import type { FrameSample, FrameSource, SourceInfo } from '@core/types';
import { centerRoi, reduceRoi } from '@core/vision/roi';
import { lockCameraSettings, openRearCamera, type CameraHandle } from '../camera.service';
import { mapMediaError } from '../errors';
import { setTorch } from '../torch.service';

/** Longest wait for the torch to confirm it is off before the camera is released anyway. */
const TORCH_OFF_TIMEOUT_MS = 300;

function createVideo(): HTMLVideoElement {
  return document.createElement('video');
}

function createRoiContext(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = defaultConfig.roi.size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is not available.');
  return ctx;
}

export class CameraFrameSource implements FrameSource {
  readonly kind = 'camera';
  private camera: CameraHandle | null = null;
  private cancelFrame: (() => void) | null = null;
  private stopping: Promise<void> | null = null;
  /** Bumped by every stop(), so a start() that was overtaken can tell. */
  private session = 0;

  /** Pass a `<video>` to show a preview. Without one, frames are read off-screen. */
  constructor(private readonly video: HTMLVideoElement = createVideo()) {
    video.muted = true;
    video.playsInline = true;
  }

  /** Rejects with an `AppError`, or with an `AbortError` if `stop()` is called meanwhile. */
  async start(onSample: (s: FrameSample) => void): Promise<SourceInfo> {
    const stopped = this.stop();
    const session = this.session; // read before awaiting, so a stop() from here on cancels us
    const assertCurrent = () => {
      if (session !== this.session) throw new DOMException('Camera start cancelled', 'AbortError');
    };
    await stopped;
    assertCurrent();

    const camera = await openRearCamera();
    if (session !== this.session) camera.stop();
    assertCurrent();
    this.camera = camera;

    try {
      this.video.srcObject = camera.stream;
      await this.video.play();
      assertCurrent();
      const torch = await setTorch(camera.track, true);
      assertCurrent();
      this.readFrames(createRoiContext(), onSample);

      const settings = camera.track.getSettings();
      return {
        width: this.video.videoWidth,
        height: this.video.videoHeight,
        torch: torch === 'off' ? 'failed' : torch,
        nominalFps: settings.frameRate,
        deviceLabel: camera.track.label,
      };
    } catch (e) {
      assertCurrent();
      await this.stop();
      throw mapMediaError(e);
    }
  }

  /** Torch off, camera released, frame loop cancelled. Safe to call at any time, repeatedly. */
  stop(): Promise<void> {
    this.session++;
    this.cancelFrame?.();
    this.cancelFrame = null;
    const camera = this.camera;
    this.camera = null;
    if (camera) {
      this.stopping = this.release(camera).finally(() => {
        this.stopping = null;
      });
    }
    return this.stopping ?? Promise.resolve();
  }

  /** Freeze exposure, focus and white balance. Call it once the finger covers the lens. */
  async lockSettings(): Promise<boolean> {
    return this.camera ? lockCameraSettings(this.camera.track) : false;
  }

  private async release(camera: CameraHandle): Promise<void> {
    await Promise.race([
      setTorch(camera.track, false),
      new Promise((resolve) => setTimeout(resolve, TORCH_OFF_TIMEOUT_MS)),
    ]);
    camera.stop();
    this.video.srcObject = null;
  }

  private readFrames(ctx: CanvasRenderingContext2D, onSample: (s: FrameSample) => void): void {
    const { video } = this;
    const { size } = defaultConfig.roi;
    let lastFrame = -1;

    /** `frame` identifies the video frame, so the same one is never sampled twice. */
    const sample = (frame: number, t: number) => {
      if (frame === lastFrame || video.videoWidth === 0) return;
      lastFrame = frame;
      const roi = centerRoi(video.videoWidth, video.videoHeight);
      ctx.drawImage(video, roi.x, roi.y, roi.w, roi.h, 0, 0, size, size);
      onSample({ t, ...reduceRoi(ctx.getImageData(0, 0, size, size).data, size, size) });
    };

    // Each step schedules the next one first, so a throwing callback cannot end the loop.
    const hasVideoCallback = typeof video.requestVideoFrameCallback === 'function';
    const next = () => {
      if (hasVideoCallback) {
        const id = video.requestVideoFrameCallback((_now, { mediaTime }) => {
          next();
          sample(mediaTime, mediaTime * 1000);
        });
        this.cancelFrame = () => video.cancelVideoFrameCallback(id);
      } else {
        const id = requestAnimationFrame((now) => {
          next();
          sample(video.currentTime, now);
        });
        this.cancelFrame = () => cancelAnimationFrame(id);
      }
    };
    next();
  }
}
