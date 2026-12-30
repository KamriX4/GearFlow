import { defineConfig } from '@playwright/test'
import config from './playwright.config'

export default defineConfig(config, {
  testMatch: '**/manual.record.ts',
  reporter: 'list',
  // Czekamy na Resume w page.pause() dopiero po załadowaniu formularza.
  timeout: 0,
  use: {
    headless: false,
    viewport: null,
    trace: 'off',
    screenshot: 'off'
  }
})
