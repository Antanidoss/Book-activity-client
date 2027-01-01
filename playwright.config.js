import { availableParallelism } from 'node:os';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/mobile',
  workers: Math.min(3, availableParallelism()),
  testMatch: '**/*.pw.js',
  use: { baseURL: 'http://127.0.0.1:4174' },
  projects: [
    {
      name: 'mobile',
      use: { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'webkit-reader',
      testMatch: ['**/reader/*.pw.js', '**/pages.pw.js'],
      grep: /120-chapter EPUB|centers the reader spinner|translucent panels|paginated reader handles|WebKit keeps EPUB|keeps chapter controls|switching from scrolling|mobile PDF|\/users remains usable/,
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'webkit-telegram',
      testMatch: '**/telegram.pw.js',
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop',
      testIgnore: '**/reader/*.pw.js',
      use: { viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: 'npm run start -- --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !process.env.CI,
  },
});
