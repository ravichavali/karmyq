import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';

dotenv.config({ quiet: true });

/**
 * Playwright E2E Test Configuration
 *
 * This configuration runs tests against the locally running Karmyq platform.
 * Make sure all services are running before executing tests.
 */
export default defineConfig({
  testDir: './tests',

  // Sprint 161: the screenshot capture suite is opt-in. Ordinary runs never discover it; the e2e-tests.yml
  // capture job sets KARMYQ_CAPTURE=1 and names the file (docs/design/sprint-161/README.md).
  testIgnore: process.env.KARMYQ_CAPTURE === '1' ? [] : ['**/13-sprint-161-capture.spec.ts'],

  // Maximum time one test can run (increased for slow-loading pages)
  timeout: 60 * 1000,

  // Test execution settings
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,

  // Reporter configuration
  reporter: [
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
    ['list']
  ],

  // Shared test settings
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  // Configure projects for major browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    // Mobile viewports
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
    },
  ],

  // Web server configuration (optional - uncomment if you want Playwright to start the app)
  // webServer: {
  //   command: 'bash scripts/dev/start.sh',
  //   url: 'http://localhost:3000',
  //   timeout: 120 * 1000,
  //   reuseExistingServer: !process.env.CI,
  // },
});
