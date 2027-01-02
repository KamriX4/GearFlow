import { defineConfig } from '@playwright/test'
import config from './playwright.config'

export default defineConfig(config, {
  testMatch: '**/manual.record.ts',
  reporter: 'list',
  // Sesję kończy Resume w Inspectorze.
  timeout: 0,
  use: {
    headless: false,
    viewport: null,
    trace: 'off',
    screenshot: 'off'
  }
})
