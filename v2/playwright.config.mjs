import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['e2e.spec.mjs', 'upgrade.e2e.spec.mjs'],
  timeout: 30_000,
  expect: { timeout: 7000 },
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    ...devices['Desktop Chrome'],
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    // The config lives in v2/, but the app's index.html lives in the repository root.
    // Playwright otherwise starts this server in v2/, serving the wrong page.
    cwd: process.cwd(),
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
