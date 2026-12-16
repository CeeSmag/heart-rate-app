// With a steady finger on the camera (T10.3, parts of T10.4).
import {
  camera,
  expect,
  expectCameraOff,
  heading,
  startMeasuring,
  test,
  waitForResult,
} from './support/app';
import { REFERENCE_BPM } from './support/videos';

test.use(camera({ video: 'finger' }));

test.describe('first visit', () => {
  test.use({ guideSeen: false });

  test('from the guide to a saved and explained result', async ({ page }) => {
    await page.goto('/');
    await heading(page, 'How to hold your finger');
    await page.getByRole('button', { name: 'Got it' }).click();
    await page.getByRole('button', { name: 'Measure' }).click();

    await test.step('measures the right heart rate and turns the camera off', async () => {
      await heading(page, 'Measuring');
      expect(await page.evaluate(() => window.cameraLog.flash)).toEqual([true]);
      await waitForResult(page);
      const bpm = Number(await page.locator('.bpm strong').textContent());
      expect(Math.abs(bpm - REFERENCE_BPM)).toBeLessThanOrEqual(5);
      await expect(page.getByText('High confidence')).toBeVisible();
      await expectCameraOff(page);
    });

    await test.step('shows how it was calculated', async () => {
      await page.getByRole('link', { name: 'How it was calculated' }).click();
      await heading(page, 'How your heart rate was calculated');
      await expect(page.locator('.stage')).toHaveCount(17);
      await expect(page.locator('.chart')).toHaveCount(13);
      await expect(page.locator('.pixels canvas')).toHaveCount(5);
      await expect(page.locator('.rules .met')).toHaveCount(4);
      await expect(page.getByText('In the book: section 3.5, page 165')).toBeVisible();
      await page.getByRole('slider').fill('0');
      await expect(page.getByText('Part 1 of 11, seconds 3 to 13')).toBeVisible();
      await page.getByRole('link', { name: 'Back' }).click();
      await heading(page, 'Your heart rate');
    });

    await test.step('keeps the result after a reload, until it is deleted', async () => {
      await page.getByRole('button', { name: 'Done' }).click();
      await page.reload();
      await expect(page.getByText(/^Last result: \d+ BPM/)).toBeVisible();
      await page.getByRole('link', { name: 'Your results' }).click();
      await expect(page.locator('.results li')).toHaveCount(1);
      await page.getByRole('button', { name: 'Delete all results' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Delete all results' }).click();
      await expect(page.getByText('No results yet.')).toBeVisible();
      await page.reload();
      await expect(page.getByText('No results yet.')).toBeVisible();
    });
  });
});

test.describe('stopping early turns the flash off', () => {
  test.beforeEach(async ({ page }) => {
    await startMeasuring(page);
    await heading(page, 'Measuring');
  });
  test.afterEach(async ({ page }) => {
    await heading(page, 'Measure your heart rate with one fingertip');
    await expectCameraOff(page);
  });

  test('with Cancel', async ({ page }) => {
    await page.getByRole('button', { name: 'Cancel' }).click();
  });

  test("with the phone's back button", async ({ page }) => {
    await page.goBack();
  });

  test('when another app comes to the front', async ({ page }) => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  });
});

test.describe('without a flash', () => {
  test.use({ flash: false });

  test('measures with lower confidence and says why', async ({ page }) => {
    await startMeasuring(page);
    await waitForResult(page);
    await expect(page.getByText('Measured without the flash')).toBeVisible();
    await expect(page.getByText('Medium confidence')).toBeVisible();
  });
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Measure' }).click();
  await expect(page.locator('.bpm')).toBeVisible({ timeout: 25_000 }); // needs the worker script
});

test.describe('in Turkish', () => {
  test.use({ locale: 'tr-TR' });

  test('follows the language of the phone', async ({ page }) => {
    await page.goto('/');
    await heading(page, 'Kalp atış hızınızı tek parmakla ölçün');
    await page.getByRole('link', { name: 'Hakkında' }).click();
    await page.getByRole('radio', { name: 'English' }).click();
    await heading(page, 'About this app');
    await page.reload();
    await heading(page, 'About this app');
  });
});
