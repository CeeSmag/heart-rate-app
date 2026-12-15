import { vi } from 'vitest';

export interface FakeTrackOptions {
  deviceId?: string;
  label?: string;
  torch?: boolean;
  capabilities?: Record<string, unknown>;
  applyError?: Error;
}

/** MediaStreamTrack stand-in that remembers applied settings like a real camera would. */
export function fakeTrack(opts: FakeTrackOptions = {}) {
  const settings: Record<string, unknown> = {
    deviceId: opts.deviceId ?? 'cam',
    width: 320,
    height: 240,
    frameRate: 30,
  };
  const track = {
    kind: 'video',
    label: opts.label ?? 'camera 0, facing back',
    readyState: 'live',
    getCapabilities: () => ({ ...(opts.torch ? { torch: true } : {}), ...opts.capabilities }),
    getSettings: () => ({ ...settings }),
    applyConstraints: vi.fn(async (c: { advanced: Record<string, unknown>[] }) => {
      if (opts.applyError) throw opts.applyError;
      Object.assign(settings, ...c.advanced);
    }),
    stop: vi.fn(() => {
      track.readyState = 'ended';
    }),
  };
  return track;
}

export type FakeTrack = ReturnType<typeof fakeTrack>;

export const asTrack = (t: FakeTrack) => t as unknown as MediaStreamTrack;

export const fakeStream = (...tracks: FakeTrack[]) =>
  ({ getTracks: () => tracks, getVideoTracks: () => tracks }) as unknown as MediaStream;

/** Phone whose lenses are opened by deviceId. The first one is the default back camera. */
export function stubCameras(lenses: FakeTrackOptions[]) {
  const opened: FakeTrack[] = [];
  const getUserMedia = vi.fn(async (c: { video: { deviceId?: { exact: string } } }) => {
    const id = c.video.deviceId?.exact ?? lenses[0]?.deviceId;
    const lens = lenses.find((l) => l.deviceId === id);
    if (!lens) throw new DOMException('no such camera', 'NotFoundError');
    if (opened.some((t) => t.readyState === 'live')) {
      throw new DOMException('another camera is open', 'NotReadableError');
    }
    const track = fakeTrack(lens);
    opened.push(track);
    return fakeStream(track);
  });
  const enumerateDevices = vi.fn(async () =>
    lenses.map((l) => ({ kind: 'videoinput', deviceId: l.deviceId, label: l.label })),
  );
  vi.stubGlobal('window', { isSecureContext: true });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices } });
  return { opened, getUserMedia, enumerateDevices };
}
