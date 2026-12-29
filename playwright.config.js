import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  workers: 1,          // every page draws heavy 3D: several at once run the machine out of memory
  fullyParallel: true,
  reporter: 'line',
  use: { baseURL: 'http://localhost:5198', channel: 'chrome', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } },
  webServer: { command: 'npx vite build --logLevel error && npx vite preview --port 5198 --strictPort', url: 'http://localhost:5198', reuseExistingServer: true },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 810 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
})
