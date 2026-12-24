import { defineConfig } from '@playwright/test'
import config from './playwright.config'

export default defineConfig(config, {
  testMatch: '**/manual.record.ts',
  reporter: 'list',
  use: { trace: 'off', screenshot: 'off' }
})
