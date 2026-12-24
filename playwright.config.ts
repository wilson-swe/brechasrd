import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.ts',
  use: { baseURL: 'http://127.0.0.1:46182' },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1512, height: 900 } } },
    { name: 'mobile', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: { command: 'npm run preview -- --ignore-lock --host 127.0.0.1 --port 46182', url: 'http://127.0.0.1:46182', reuseExistingServer: false },
});
