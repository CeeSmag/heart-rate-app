// Flashlight control through Image Capture constraints (T4.5).
import { applyCameraSettings, hasTorch } from './mediaTrack';

export type TorchResult = 'on' | 'off' | 'unsupported' | 'failed';

export async function setTorch(track: MediaStreamTrack, on: boolean): Promise<TorchResult> {
  if (!hasTorch(track)) return 'unsupported';
  try {
    await applyCameraSettings(track, { torch: on });
    return on ? 'on' : 'off';
  } catch {
    return 'failed';
  }
}
