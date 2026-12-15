import { camera, expect, expectCameraOff, startMeasuring, test } from './support/app';

test.use(camera({ video: 'noPulse' }));

test('gives tips instead of a wrong number, and shows what it saw', async ({ page }) => {
  await startMeasuring(page);
  await expect(page.getByRole('heading', { name: 'No clear pulse found' })).toBeVisible({
    timeout: 40_000,
  });
  await expectCameraOff(page);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.getByRole('link', { name: 'How it was calculated' }).click();
  await expect(page.getByText('That is why you got no heart rate.')).toBeVisible();
});
