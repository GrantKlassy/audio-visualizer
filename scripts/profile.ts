import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { softwareArgs } from '../playwright.config.ts'

// Opt-in benchmark of the production artifact. No instrumentation in the app.
const software = process.argv.includes('--software')
const mode = process.argv.find(arg => arg.startsWith('--mode='))?.slice(7)
  ?? (process.argv.includes('--afterglow') ? 'afterglow' : 'spectrum')
if (!['spectrum', 'afterglow', 'undertow', 'depth-charge', 'parallax', 'supercoil'].includes(mode)) throw new Error('Unknown mode')
const overview = process.argv.includes('--overview')
const depth = overview || process.argv.includes('--3d')
const bars = process.argv.find(arg => arg.startsWith('--bars='))?.slice(7)
const server = await preview({ preview: { port: 4198, strictPort: true, host: '127.0.0.1' } })
try {
  const browser = await chromium.launch(software ? { args: softwareArgs } : { headless: false })
  try {
    const session = await browser.newBrowserCDPSession()
    const { gpu } = await session.send('SystemInfo.getInfo')
    console.log('Chromium', browser.version(), gpu.auxAttributes?.glRenderer,
      '1080 × 720, Auto', mode, overview ? 'overview' : depth ? 'zoomed' : 'home')
    for (const query of ['', '?backend=webgl']) {
      const page = await browser.newPage({ viewport: { width: 1080, height: 720 } })
      // Reproducible, silent input for the benchmark only. Exercise fast hits,
      // sustained lows and treble without accessing the user's display.
      await page.addInitScript(() => {
        window.AudioWorkletNode = class extends AudioWorkletNode {
          constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
            super(ctx, name, options)
            this.port.addEventListener('message', () => {
              performance.mark('analysis-live')
            }, { once: true })
          }
        }
        navigator.mediaDevices.getDisplayMedia = async () => {
          const ctx = new AudioContext()
          const sink = ctx.createMediaStreamDestination()
          const source = ctx.createBufferSource()
          source.buffer = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate)
          const samples = source.buffer.getChannelData(0)
          for (let i = 0; i < samples.length; i++) {
            const t = i / ctx.sampleRate
            samples[i] = 0.7 * Math.sin(2 * Math.PI * 48 * t) * Math.exp(-7 * t)
              + 0.1 * Math.sin(2 * Math.PI * 750 * t)
              + 0.16 * Math.sin(2 * Math.PI * 8000 * t) * Math.exp(-24 * (t % 0.125))
          }
          source.loop = true
          source.connect(sink)
          source.start()
          return sink.stream
        }
      })
      const url = new URL('http://127.0.0.1:4198/' + query)
      url.searchParams.set('visualization', mode)
      await page.goto(url.href)
      const canvas = page.locator('canvas[data-ready]')
      await canvas.waitFor()
      if (bars && mode === 'spectrum') {
        await page.getByRole('button', { name: 'Settings' }).click()
        await page.getByRole('slider', { name: 'Bars', exact: true }).fill(bars)
        await page.keyboard.press('Escape')
      }
      if (mode === 'spectrum') console.log(await page.locator('input[type=range][aria-label=Bars]').inputValue(), 'bars')
      await page.getByRole('button', { name: 'Share system audio' }).click()
      await page.getByRole('button', { name: 'Stop sharing system audio' }).waitFor()
      await page.waitForFunction(() => performance.getEntriesByName('analysis-live').length > 0)
      if (depth) {
        await page.mouse.move(540, 360)
        await page.mouse.wheel(0, overview ? 350 : -200)
        await page.locator('canvas[data-exploring]').waitFor()
      }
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
      const size = await canvas.evaluate(c => [(c as HTMLCanvasElement).width, (c as HTMLCanvasElement).height])
      console.log(query || 'Automatic', await canvas.getAttribute('data-ready'), size, result)
      await page.close()
    }
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
