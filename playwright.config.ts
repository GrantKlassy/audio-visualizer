import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.VISUALIZER_TEST_PORT ?? 4197)
const baseURL = `http://127.0.0.1:${port}/audio-visualizer/`

export const softwareArgs = [
  '--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--disable-vulkan-surface',
]

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 12_000 },
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL,
    viewport: { width: 940, height: 630 },
  },
  projects: [
    { name: 'chromium', testIgnore: 'ios.spec.ts', use: { browserName: 'chromium', launchOptions: { args: softwareArgs } } },
    { name: 'webkit', testMatch: 'ios.spec.ts', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort --base /audio-visualizer/`,
    url: baseURL,
  },
})
