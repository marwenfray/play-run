import { defineConfig } from '@playwright/test'

// Play Run passes the base URL in BASE_URL. Without it, the public site is used.
const baseURL = process.env.BASE_URL || 'https://www.booking.com'

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // One at a time: this is somebody else's website, so keep the load low.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    viewport: { width: 1280, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    // Uses the Microsoft Edge that is already installed, so nothing has to be downloaded.
    { name: 'edge', use: { channel: 'msedge' } },
    // Needs `npx playwright install chromium` once.
    { name: 'chromium', use: { browserName: 'chromium' } }
  ]
})
