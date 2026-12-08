import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  use: { baseURL: process.env.BASE_URL },
  projects: [{ name: 'alpha' }, { name: 'beta' }]
})
