import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:8000',
    ignoreHTTPSErrors: process.env.PLAYWRIGHT_LOCAL_TLS === 'true',
  },
});
