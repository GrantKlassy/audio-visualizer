import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { softwareArgs } from '../playwright.config.ts'

// Opt-in benchmark of the production artifact. No instrumentation in the app.
const software = process.argv.includes('--software')
const server = await preview({ preview: { port: 4198, strictPort: true, host: '127.0.0.1' } })
try {
  const browser = await chromium.launch(software ? { args: softwareArgs } : { headless: false })
  try {
    console.log('Chromium', browser.version(), software ? 'SwiftShader' : 'headed', '1080 × 720, Auto')
    for (const query of ['', '?backend=webgl']) {
      const page = await browser.newPage({ viewport: { width: 1080, height: 720 } })
      await page.goto('http://127.0.0.1:4198/' + query)
      const canvas = page.locator('canvas[data-ready]')
      await canvas.waitFor()
      await page.getByRole('button', { name: 'Play', exact: true }).click()
      await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
      await page.waitForTimeout(6000)
      const result = await page.evaluate(() => new Promise(resolve => {
        const durations: number[] = []
        let start = 0, last = 0
        function sample(now: number) {
          if (!start) start = now
          if (last) durations.push(now - last)
          last = now
          if (now - start < 8000) {
            requestAnimationFrame(sample)
            return
          }
          durations.sort((a, b) => a - b)
          const mean = (now - start) / durations.length
          const variance = durations.reduce((sum, ms) => sum + (ms - mean) ** 2, 0) / durations.length
          resolve({
            fps: 1000 / mean,
            meanMs: mean,
            deviationMs: Math.sqrt(variance),
            p95Ms: durations[Math.floor(durations.length * 0.95)],
          })
        }
        requestAnimationFrame(sample)
      }))
      console.log(query || 'Automatic', await canvas.getAttribute('data-ready'), result)
      await page.close()
    }
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
