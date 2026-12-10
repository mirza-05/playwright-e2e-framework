import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 3100);
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}`;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]]
    : [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    // API tests need no browser, so they run in their own fast project.
    { name: 'api', testMatch: /api\/.*\.spec\.ts/ },

    { name: 'chromium', testIgnore: /api\//, use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testIgnore: /api\//, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: /api\//, use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chrome', testIgnore: /api\//, use: { ...devices['Pixel 7'] } },
  ],

  // Starts the demo app before the run. Set BASE_URL to test an app that is already running elsewhere.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'node app/server.js',
        url: `${baseURL}/api/health`,
        // The mutation check edits the app between runs, so it must always start a fresh server.
        reuseExistingServer: !isCI && !process.env.MUTATION_RUN,
        env: { PORT: String(PORT) },
        timeout: 30_000,
      },
});
