import { camera, expect, expectCameraOff, heading, startMeasuring, test } from './support/app';

test.use(camera({ video: 'lifted' }));

test('starts over when the finger is lifted', async ({ page }) => {
  await startMeasuring(page);
  await heading(page, 'Measuring');
  const progress = page.getByRole('progressbar', { name: 'Measurement progress' });
  await expect(progress).not.toHaveAttribute('aria-valuenow', '0');
  await expect(
    page.getByRole('heading', { name: 'Your finger moved, starting again' }),
  ).toBeVisible({
    timeout: 12_000,
  });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await heading(page, 'Finger found');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expectCameraOff(page);
});
