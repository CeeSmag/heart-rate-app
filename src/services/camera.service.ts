// Rear camera access (T4.4, implementation-plan.md §9).
import { defaultConfig } from '@core/config';
import {
  CameraUnavailableError,
  InsecureContextError,
  mapMediaError,
  UnsupportedBrowserError,
  type AppError,
} from './errors';
import {
  applyCameraSettings,
  getCapabilities,
  hasTorch,
  type CameraConstraintSet,
  type CameraSettings,
} from './mediaTrack';

export type CameraConfig = typeof defaultConfig.camera;

export interface CameraHandle {
  stream: MediaStream;
  track: MediaStreamTrack;
  /** Release the camera. Safe to call more than once. */
  stop(): void;
}

const BACK_CAMERA = /back|rear|environment/i;

/** Why this browser can never open a camera on this page, or `null` if it can be tried (T9.10). */
export function findCameraBlocker(): AppError | null {
  if (!window.isSecureContext) return new InsecureContextError('Camera access requires HTTPS.');
  if (!navigator.mediaDevices?.getUserMedia) {
    return new UnsupportedBrowserError('This browser has no camera API.');
  }
  return null;
}

export async function openRearCamera(
  cfg: CameraConfig = defaultConfig.camera,
): Promise<CameraHandle> {
  const blocked = findCameraBlocker();
  if (blocked) throw blocked;
  try {
    return await preferTorchCamera(await open(cfg), cfg);
  } catch (e) {
    throw mapMediaError(e);
  }
}

async function open(cfg: CameraConfig, deviceId?: string): Promise<CameraHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: cfg.facingMode } }),
      width: { ideal: cfg.width },
      height: { ideal: cfg.height },
      frameRate: { ideal: cfg.frameRate },
    },
  });
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stop();
    throw new CameraUnavailableError('The camera returned no video track.');
  }
  return { stream, track, stop };
}

/**
 * On multi-lens phones the default back camera may be one without the flash. Try the other back
 * cameras, and go back to the first one if none has a torch.
 */
async function preferTorchCamera(first: CameraHandle, cfg: CameraConfig): Promise<CameraHandle> {
  // Without getCapabilities there is no way to tell the lenses apart.
  if (!first.track.getCapabilities || hasTorch(first.track)) return first;

  const firstId = first.track.getSettings().deviceId;
  const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  const others = devices.filter(
    (d) =>
      d.kind === 'videoinput' && d.deviceId && d.deviceId !== firstId && BACK_CAMERA.test(d.label),
  );
  if (others.length === 0) return first;

  first.stop(); // most phones cannot hold two cameras open at once
  for (const { deviceId } of others) {
    try {
      const candidate = await open(cfg, deviceId);
      if (hasTorch(candidate.track)) return candidate;
      candidate.stop();
    } catch {
      // This lens cannot be opened, try the next one.
    }
  }
  return open(cfg, firstId);
}

/**
 * Freeze focus, exposure and white balance so the camera does not compensate for the pulse.
 * Call this only once the finger covers the lens, otherwise the wrong exposure gets frozen.
 * Returns false if nothing could be locked.
 */
export async function lockCameraSettings(track: MediaStreamTrack): Promise<boolean> {
  const caps = getCapabilities(track);
  const lock: CameraConstraintSet = {};
  for (const mode of ['focusMode', 'exposureMode', 'whiteBalanceMode'] as const) {
    if (caps[mode]?.includes('manual')) lock[mode] = 'manual';
  }
  if (Object.keys(lock).length === 0) return false;
  // Each applyConstraints call replaces the previous one, so carry the torch over.
  if ((track.getSettings() as CameraSettings).torch) lock.torch = true;
  try {
    await applyCameraSettings(track, lock);
    return true;
  } catch {
    return false;
  }
}
