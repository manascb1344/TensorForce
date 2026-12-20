import { defineConfig } from '@playwright/test';

export default defineConfig({
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: 'list',
  use: {
    launchOptions: { args: ['--disable-dev-shm-usage', '--disable-gpu'] },
  },
});
