// iPhones give upright camera pictures, which must fit the round light as well.
import { camera, expect, heading, startMeasuring, test } from './support/app';

test.use(camera({ video: 'upright' }));

test('an upright camera picture fits into the circle', async ({ page }) => {
  // Chromium would cut the picture to the size the app asks for, iPhones turn it instead.
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    devices.getUserMedia = () => open({ video: true });
  });
  await startMeasuring(page);
  await heading(page, 'Measuring');
  const video = page.locator('.disc-video');
  expect(await video.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight])).toEqual([
    240, 320,
  ]);
  const disc = await page.locator('.disc').boundingBox();
  expect(disc?.width).toBeCloseTo(disc?.height ?? 0, 0);
  expect(await video.boundingBox()).toEqual(disc);
  expect(await page.locator('.disc-content').boundingBox()).toEqual(disc); // so the text is centred
});
