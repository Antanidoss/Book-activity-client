import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/production',
  testMatch: '**/*.pw.js',
  use: { baseURL: 'http://127.0.0.1:4175' },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4175 --strictPort',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    timeout: 120000,
  },
});
