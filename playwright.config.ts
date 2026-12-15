import { defineConfig } from '@playwright/test'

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
    baseURL: 'http://127.0.0.1:4197/audio-visualizer/',
    viewport: { width: 940, height: 630 },
    launchOptions: { args: softwareArgs },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4197 --strictPort --base /audio-visualizer/',
    url: 'http://127.0.0.1:4197/audio-visualizer/',
  },
})
