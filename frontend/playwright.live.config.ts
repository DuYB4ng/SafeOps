import { defineConfig } from '@playwright/test';

// Use services already running locally. Credentials must be supplied explicitly.
export default defineConfig({
  testDir: './test-live',
  workers: 1,
  timeout: 1200000,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    browserName: 'chromium',
    // Auth responses and cookies contain credentials: never capture network traces.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
