import { defineConfig } from '@playwright/test'

// Chrome installé sur le poste par défaut. BROWSER_CHANNEL=chromium utilise le navigateur
// de Playwright, après `pnpm exec playwright install chromium`.
const channel = process.env.BROWSER_CHANNEL ?? 'chrome'

export default defineConfig({
  testDir: './tests',
  workers: 2,
  timeout: 30_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:5183',
    channel,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
  },
})
