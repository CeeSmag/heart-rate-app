import { camera, expect, expectCameraOff, startMeasuring, test } from './support/app';

test.use(camera({}));

test('gives up after 30 seconds without a finger', async ({ page }) => {
  await startMeasuring(page);
  await expect(page.getByRole('heading', { name: 'No finger found' })).toBeVisible({
    timeout: 40_000,
  });
  await expectCameraOff(page);
});
