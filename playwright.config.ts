import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173/buyer-cabinet/'
export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  use: {
    baseURL,
    locale: 'ru-RU',
    channel: process.env.PW_CHANNEL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 960 } } },
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command:
      'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --base /buyer-cabinet/',
    url: baseURL,
    reuseExistingServer: false,
  },
})
