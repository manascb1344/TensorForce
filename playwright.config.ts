import { defineConfig } from '@playwright/test';

export default defineConfig({
  timeout: 600_000,
  expect: { timeout: 180_000 },
  workers: 1,
  reporter: 'list',
  use: {
    launchOptions: { args: [] },
  },
});
