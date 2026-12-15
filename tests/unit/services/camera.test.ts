import { afterEach, describe, expect, it, vi } from 'vitest';
import { lockCameraSettings, openRearCamera } from '@services/camera.service';
import { setTorch } from '@services/torch.service';
import { keepScreenOn } from '@services/wakeLock.service';
import { asTrack, fakeTrack, stubCameras } from './fakes';

afterEach(() => vi.unstubAllGlobals());

describe('openRearCamera (T4.4)', () => {
  it('refuses insecure pages and browsers without a camera API', async () => {
    vi.stubGlobal('window', { isSecureContext: false });
    await expect(openRearCamera()).rejects.toMatchObject({ code: 'E_INSECURE' });
    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', {});
    await expect(openRearCamera()).rejects.toMatchObject({ code: 'E_UNSUPPORTED' });
  });

  it('maps a refused permission', async () => {
    const { getUserMedia } = stubCameras([]);
    getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    await expect(openRearCamera()).rejects.toMatchObject({ code: 'E_PERMISSION' });
  });

  it('keeps the default camera when it has a torch', async () => {
    const { opened, enumerateDevices } = stubCameras([
      { deviceId: 'main', label: 'facing back', torch: true },
    ]);
    const cam = await openRearCamera();
    expect(cam.track).toBe(opened[0]);
    expect(enumerateDevices).not.toHaveBeenCalled();
  });

  it('switches to the back lens that has the torch and leaves only that one open', async () => {
    const { opened } = stubCameras([
      { deviceId: 'wide', label: 'camera 2, facing back' },
      { deviceId: 'selfie', label: 'camera 1, facing front', torch: true },
      { deviceId: 'tele', label: 'camera 3, facing back' },
      { deviceId: 'main', label: 'camera 0, facing back', torch: true },
    ]);
    const cam = await openRearCamera();
    expect(cam.track.getSettings().deviceId).toBe('main');
    expect(opened.map((t) => [t.getSettings().deviceId, t.readyState])).toEqual([
      ['wide', 'ended'],
      ['tele', 'ended'],
      ['main', 'live'],
    ]);
  });

  it('returns to the default camera when no back lens has a torch', async () => {
    const { opened } = stubCameras([
      { deviceId: 'main', label: 'Back Camera' },
      { deviceId: 'wide', label: 'Back Ultra Wide Camera' },
    ]);
    const cam = await openRearCamera();
    expect(cam.track.getSettings().deviceId).toBe('main');
    expect(opened.filter((t) => t.readyState === 'live')).toHaveLength(1);
  });

  it('does not cycle through cameras that are not back cameras', async () => {
    const { getUserMedia } = stubCameras([
      { deviceId: 'a', label: 'HD Webcam' },
      { deviceId: 'b', label: 'USB Camera' },
    ]);
    await openRearCamera();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('can be stopped twice', async () => {
    const { opened } = stubCameras([{ deviceId: 'main', label: 'facing back', torch: true }]);
    const cam = await openRearCamera();
    cam.stop();
    cam.stop();
    expect(opened[0]?.readyState).toBe('ended');
  });
});

describe('lockCameraSettings', () => {
  it('locks only what the camera supports and keeps the torch on', async () => {
    const track = fakeTrack({
      torch: true,
      capabilities: { exposureMode: ['continuous', 'manual'], focusMode: ['continuous'] },
    });
    await setTorch(asTrack(track), true);
    expect(await lockCameraSettings(asTrack(track))).toBe(true);
    expect(track.applyConstraints).toHaveBeenLastCalledWith({
      advanced: [{ exposureMode: 'manual', torch: true }],
    });
  });

  it('reports false when locking is unsupported or rejected', async () => {
    expect(await lockCameraSettings(asTrack(fakeTrack()))).toBe(false);
    const rejecting = fakeTrack({
      capabilities: { exposureMode: ['manual'] },
      applyError: new Error('nope'),
    });
    expect(await lockCameraSettings(asTrack(rejecting))).toBe(false);
  });
});

describe('setTorch (T4.5)', () => {
  it('returns on, off, unsupported or failed', async () => {
    const track = fakeTrack({ torch: true });
    expect(await setTorch(asTrack(track), true)).toBe('on');
    expect(track.getSettings()).toMatchObject({ torch: true });
    expect(await setTorch(asTrack(track), false)).toBe('off');
    expect(track.getSettings()).toMatchObject({ torch: false });
    expect(await setTorch(asTrack(fakeTrack()), true)).toBe('unsupported');
    const failing = fakeTrack({ torch: true, applyError: new Error('nope') });
    expect(await setTorch(asTrack(failing), true)).toBe('failed');
  });

  it('treats a browser without getCapabilities as unsupported', async () => {
    expect(await setTorch({} as MediaStreamTrack, true)).toBe('unsupported');
  });
});

describe('keepScreenOn (T4.9)', () => {
  it('holds the lock until released', async () => {
    const release = vi.fn(async () => {});
    vi.stubGlobal('navigator', { wakeLock: { request: vi.fn(async () => ({ release })) } });
    const letSleep = await keepScreenOn();
    expect(release).not.toHaveBeenCalled();
    await letSleep();
    expect(release).toHaveBeenCalledOnce();
  });

  it('silently does nothing when unsupported or refused', async () => {
    vi.stubGlobal('navigator', {});
    await expect((await keepScreenOn())()).resolves.toBeUndefined();
    const request = vi.fn(() => Promise.reject(new DOMException('low battery', 'NotAllowedError')));
    vi.stubGlobal('navigator', { wakeLock: { request } });
    await expect((await keepScreenOn())()).resolves.toBeUndefined();
  });
});
