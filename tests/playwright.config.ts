// Browser tests of the production build with a fake camera (T10.2).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
/** An installed Chromium is used if there is one. CI installs the one of Playwright. */
const installed = process.env.CI ? undefined : ['/usr/bin/chromium'].find((p) => existsSync(p));

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/support/videos.ts',
  outputDir: '../test-results',
  // A measurement takes 24 s of real time.
  timeout: 60_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Pixel 7'],
    ...(installed ? { launchOptions: { executablePath: installed } } : { channel: 'chromium' }),
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  webServer: {
    // CI has the build already. Anywhere else, never test an old one by accident.
    command: `${process.env.CI ? '' : 'npm run build && '}node tools/serveDist.ts`,
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
