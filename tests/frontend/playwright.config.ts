import { defineConfig } from '@playwright/test'

const baseURL = 'http://localhost:3000'
export default defineConfig({
  testDir: './specs',
  timeout: 60000,
  expect: { timeout: 12000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    serviceWorkers: 'block',
    timezoneId: 'Europe/Warsaw',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'node node_modules/nuxt/bin/nuxt.mjs dev',
    cwd: '../../workshop-frontend',
    url: baseURL + '/rezerwacja',
    reuseExistingServer: !process.env.CI,
    env: { NUXT_PUBLIC_API_BASE: 'http://localhost:5073/api', NUXT_TELEMETRY_DISABLED: '1' },
    timeout: 180000
  }
})
