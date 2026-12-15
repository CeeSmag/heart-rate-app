// The Image Capture fields that TypeScript's DOM types leave out.
type LockableMode = 'focusMode' | 'exposureMode' | 'whiteBalanceMode';

export interface CameraCapabilities
  extends MediaTrackCapabilities, Partial<Record<LockableMode, string[]>> {
  torch?: boolean;
}

export interface CameraSettings extends MediaTrackSettings {
  torch?: boolean;
}

export interface CameraConstraintSet
  extends MediaTrackConstraintSet, Partial<Record<LockableMode, string>> {
  torch?: boolean;
}

export function getCapabilities(track: MediaStreamTrack): CameraCapabilities {
  return track.getCapabilities?.() ?? {};
}

export function hasTorch(track: MediaStreamTrack): boolean {
  return Boolean(getCapabilities(track).torch);
}

export async function applyCameraSettings(
  track: MediaStreamTrack,
  settings: CameraConstraintSet,
): Promise<void> {
  await track.applyConstraints({ advanced: [settings] });
}
