import { camera, expect, heading, startMeasuring, test } from './support/app';

test.use(camera({ allow: false }));

test('explains how to allow the camera after it was refused', async ({ page }) => {
  await startMeasuring(page);
  await heading(page, 'The camera is blocked');
  await expect(page.getByText('Allow the camera.')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await heading(page, 'Measure your heart rate with one fingertip');
});
