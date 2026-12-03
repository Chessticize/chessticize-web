import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT || 3000)
const host = '127.0.0.1'

export default defineConfig({
  testDir: './e2e',
  testIgnore: /production-v2-validation\.spec\.ts/,
  timeout: 60_000,
  expect: {
    timeout: 30_000,
  },
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://${host}:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // page.route can't see requests a service worker makes; e2e/pwa.spec.ts opts back in.
    serviceWorkers: 'block',
  },
  webServer: {
    command: `./node_modules/.bin/next build && ./node_modules/.bin/next start -H ${host} -p ${port}`,
    url: `http://${host}:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:8080',
      NEXT_PUBLIC_USE_FIREBASE_EMULATOR: 'false',
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      testMatch: /(core-routes|i18n)\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
})
