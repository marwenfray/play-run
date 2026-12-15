import { defineConfig } from '@playwright/test'

// A small shop suite for screenshots of Play Run: no browser needed, just timings and results.
export default defineConfig({
  testDir: './tests',
  workers: 3,
  retries: 1,
  fullyParallel: true,
  projects: [{ name: 'chromium' }]
})