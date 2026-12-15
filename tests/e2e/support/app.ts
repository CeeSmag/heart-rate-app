// Shared steps of the browser tests.
import { test as base, expect, type Page } from '@playwright/test';
import config from '../../../playwright.config';
import { videoPath, type VideoName } from './videos';

/** Chromium options for `test.use()` at the top of a file. Without a video: a test pattern. */
export function camera({ video, allow = true }: { video?: VideoName; allow?: boolean }) {
  return {
    launchOptions: {
      ...config.use?.launchOptions,
      args: [
        '--use-fake-device-for-media-stream',
        ...(video ? [`--use-file-for-fake-video-capture=${videoPath(video)}`] : []),
        allow ? '--use-fake-ui-for-media-stream' : '--deny-permission-prompts',
      ],
    },
  };
}

interface Options {
  /** Simulate a flash, which the fake camera does not have. */
  flash: boolean;
  guideSeen: boolean;
}

interface CameraLog {
  flash: boolean[];
  tracks: MediaStreamTrack[];
}
declare global {
  interface Window {
    cameraLog: CameraLog;
  }
}

export const test = base.extend<Options>({
  flash: [true, { option: true }],
  guideSeen: [true, { option: true }],

  page: async ({ page, flash, guideSeen }, use) => {
    await page.addInitScript(
      (options) => {
        window.cameraLog = { flash: [], tracks: [] };
        const devices = navigator.mediaDevices;
        const open = devices.getUserMedia.bind(devices);
        devices.getUserMedia = async (constraints) => {
          const stream = await open(constraints);
          window.cameraLog.tracks.push(...stream.getTracks());
          return stream;
        };
        if (options.flash) {
          MediaStreamTrack.prototype.getCapabilities = () => ({ torch: true }) as never;
          MediaStreamTrack.prototype.applyConstraints = async (c) => {
            const set = (c?.advanced?.[0] ?? c) as { torch?: boolean };
            if (set.torch !== undefined) window.cameraLog.flash.push(set.torch);
          };
        }
        if (options.guideSeen) localStorage.setItem('guideSeen', '1');
      },
      { flash, guideSeen },
    );

    // Nothing may fail silently, least of all because of the Content Security Policy.
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(m.text());
    });
    await use(page);
    expect(problems).toEqual([]);
  },
});

export { expect };

export const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

export async function startMeasuring(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Measure' }).click();
}

export const waitForResult = (page: Page) =>
  expect(page.getByRole('heading', { name: 'Your heart rate' })).toBeVisible({ timeout: 40_000 });

/** The most important promise of the app: whatever happened, flash off and camera released. */
export async function expectCameraOff(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => ({
        flash: window.cameraLog.flash.at(-1),
        tracks: window.cameraLog.tracks.map((track) => track.readyState),
      })),
    )
    .toEqual({ flash: false, tracks: ['ended'] });
}
