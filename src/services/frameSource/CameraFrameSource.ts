// Live camera frames reduced to FrameSamples (T4.6, implementation-plan.md §9).
// Image sensing and acquisition: Gonzalez & Woods, section 2.3, p. 57.
// Image interpolation (shrinking): section 2.4, p. 77, done by the browser in `drawImage`.
import { defaultConfig } from '@core/config';
import type { CameraPicture, FrameSample, FrameSource, Picture, SourceInfo } from '@core/types';
import { channelStatistics, regionOfInterest } from '@core/imageProcessing/index';
import { lockCameraSettings, openRearCamera, type CameraHandle } from '../camera.service';
import { mapMediaError } from '../errors';
import { setTorch } from '../torch.service';

/** Longest wait for the torch to confirm it is off before the camera is released anyway. */
const TORCH_OFF_TIMEOUT_MS = 300;

interface PresentedFrame {
  now: number;
  meta: VideoFrameCallbackMetadata;
}

/**
 * Ways to time a frame in ms, best first. WebKit (every iPhone browser) leaves `mediaTime` at 0
 * for camera streams, so the first clock that advances between two frames is used.
 */
const FRAME_CLOCKS: readonly ((f: PresentedFrame) => number)[] = [
  ({ meta }) => meta.mediaTime * 1000,
  ({ meta }) => meta.captureTime ?? NaN,
  ({ now }) => now,
];

function createVideo(): HTMLVideoElement {
  return document.createElement('video');
}

function createContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is not available.');
  return ctx;
}

const createRoiContext = () => createContext(defaultConfig.roi.size, defaultConfig.roi.size);

/** Cut the region of interest out of the current picture and shrink it to the size of `ctx`. */
function shrinkRegion(ctx: CanvasRenderingContext2D, video: HTMLVideoElement): Picture {
  const { size } = defaultConfig.roi;
  const roi = regionOfInterest(video.videoWidth, video.videoHeight);
  ctx.drawImage(video, roi.x, roi.y, roi.w, roi.h, 0, 0, size, size);
  return { width: size, height: size, pixels: ctx.getImageData(0, 0, size, size).data };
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

  takePicture(): CameraPicture | null {
    const { videoWidth: width, videoHeight: height } = this.video;
    if (!this.camera || width === 0) return null;
    const ctx = createContext(width, height);
    ctx.drawImage(this.video, 0, 0, width, height);
    return {
      full: { width, height, pixels: ctx.getImageData(0, 0, width, height).data },
      region: regionOfInterest(width, height),
      shrunk: shrinkRegion(createRoiContext(), this.video),
    };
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

    const sample = (t: number) => {
      if (video.videoWidth === 0) return;
      const { pixels, width, height } = shrinkRegion(ctx, video);
      onSample({ t, ...channelStatistics(pixels, width, height) });
    };

    // The first frame only serves to pick the clock. Frames whose time did not advance are repeats.
    let previous: PresentedFrame | undefined;
    let clock: (typeof FRAME_CLOCKS)[number] | undefined;
    const onVideoFrame = (frame: PresentedFrame) => {
      const last = previous;
      if (last) clock ??= FRAME_CLOCKS.find((time) => time(frame) > time(last));
      if (last && !(clock && clock(frame) > clock(last))) return;
      previous = frame;
      if (clock) sample(clock(frame));
    };

    let lastPosition = -1;
    const onAnimationFrame = (now: number) => {
      if (video.currentTime === lastPosition) return;
      lastPosition = video.currentTime;
      sample(now);
    };

    // Each step schedules the next one first, so a throwing callback cannot end the loop.
    const hasVideoCallback = typeof video.requestVideoFrameCallback === 'function';
    const next = () => {
      if (hasVideoCallback) {
        const id = video.requestVideoFrameCallback((now, meta) => {
          next();
          onVideoFrame({ now, meta });
        });
        this.cancelFrame = () => video.cancelVideoFrameCallback(id);
      } else {
        const id = requestAnimationFrame((now) => {
          next();
          onAnimationFrame(now);
        });
        this.cancelFrame = () => cancelAnimationFrame(id);
      }
    };
    next();
  }
}
