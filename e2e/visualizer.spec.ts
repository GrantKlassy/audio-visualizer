import { expect, test, type Page } from '@playwright/test'
import { Metric } from '../src/audio/metrics'

function wav() {
  const rate = 48000, samples = rate * 8
  const data = Buffer.alloc(44 + samples * 2)
  data.write('RIFF')
  data.writeUInt32LE(36 + samples * 2, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(rate, 24)
  data.writeUInt32LE(rate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(16000 * Math.sin(i * Math.PI / 24)), 44 + i * 2)
  return { name: 'tone.wav', mimeType: 'audio/wav', buffer: data }
}

declare global {
  interface Window {
    features?: Float32Array
    worklet?: string
    stopped?: MediaStreamTrack
    revoked?: string
    connections: string[]
    fake: MediaStream
  }
}

async function load(page: Page, webgpu = false) {
  await page.addInitScript(() => {
    const Original = window.AudioWorkletNode
    window.AudioWorkletNode = class extends Original {
      constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(ctx, name, options)
        this.port.addEventListener('message', event => { window.features = event.data })
      }
    }
    const revoke = URL.revokeObjectURL
    URL.revokeObjectURL = url => { window.revoked = url; revoke(url) }
  })
  await page.goto(webgpu ? './' : './?backend=webgl')
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', webgpu ? 'WebGPU' : 'WebGL2')
  await expect(page.locator('pre')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function choose(page: Page, name: string) {
  await button(page, 'Audio source').click()
  await page.getByRole('button', { name: new RegExp('^' + name) }).click()
}

test('WebGPU renders, plays the demo and flashes on the controlled signal', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await load(page, true)
  await button(page, 'Play').click()
  await expect(button(page, 'Pause')).toBeVisible()
  await expect.poll(() => page.evaluate(i => window.features?.[i] || 0, Metric.bass)).toBeGreaterThan(0.2)
  await button(page, 'Pause').click()
  await choose(page, 'Sync test')
  await page.waitForFunction(() => document.querySelector('.flash:not([hidden])'))
  await expect(page.locator('.flash')).toBeHidden()
  await expect(page.locator('canvas')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('WebGL2 loads production worklet, analyzes a file, seeks and releases its URL', async ({ page }) => {
  const requests: string[] = []
  await page.addInitScript(() => {
    const loadModule = Worklet.prototype.addModule
    Worklet.prototype.addModule = function (url, options) {
      window.worklet = String(url)
      return loadModule.call(this, url, options)
    }
  })
  page.on('request', request => requests.push(request.url()))
  await load(page)
  await page.locator('[type=file]').setInputFiles(wav())
  await expect(button(page, 'Pause')).toBeVisible()
  await expect.poll(() => page.evaluate(i => window.features?.[i] || 0, Metric.mid)).toBeGreaterThan(0.8)
  expect(await page.evaluate(i => window.features?.[i], Metric.rms)).toBeCloseTo(0.345, 1)
  await button(page, 'Pause').click()
  const seek = page.getByRole('slider', { name: 'Seek' })
  await expect(seek).toHaveAttribute('max', '8')
  await seek.fill('4')
  await button(page, 'Play').click()
  await expect.poll(() => seek.evaluate(e => (e as HTMLInputElement).valueAsNumber)).toBeGreaterThan(4)
  await choose(page, 'Demo track')
  await expect(button(page, 'Pause')).toBeVisible()
  expect(await page.evaluate(() => window.revoked)).toContain('blob:')
  expect(await page.evaluate(() => window.worklet)).toMatch(/audio-visualizer\/assets\/analysis.worklet-.*\.js/)
  expect(requests.every(url => url.startsWith('blob:') || url.startsWith('http://127.0.0.1:4197/'))).toBe(true)
})

test('denial, missing track and unavailable capture leave alternatives usable', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'))
    navigator.mediaDevices.getDisplayMedia = async () => new MediaStream()
  })
  await load(page)
  await choose(page, 'Microphone')
  await expect(page.getByRole('alert')).toContainText('permission denied')
  await choose(page, 'Browser tab')
  await expect(page.getByRole('alert')).toContainText('No audio')
  await page.evaluate(() => Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { value: undefined }))
  await button(page, 'Audio source').click()
  await expect(page.getByRole('button', { name: /System audio/ })).toBeDisabled()
  await page.keyboard.press('Escape')
  await button(page, 'Play').click()
  await expect(button(page, 'Pause')).toBeVisible()
})

test('capture remains indicated while hidden, has no monitor and ends on switch or track loss', async ({ page }) => {
  await page.addInitScript(() => {
    window.connections = []
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = new Proxy(connect, {
      apply(target, that, args) {
        if (that instanceof MediaStreamAudioSourceNode) window.connections.push(args[0].constructor.name)
        return Reflect.apply(target, that, args)
      },
    })
    navigator.mediaDevices.getDisplayMedia = navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const osc = ctx.createOscillator()
      const destination = ctx.createMediaStreamDestination()
      osc.connect(destination)
      osc.start()
      window.fake = destination.stream
      window.stopped = window.fake.getAudioTracks()[0]
      return window.fake
    }
  })
  await load(page)
  await choose(page, 'System audio')
  await expect(page.getByText('Live capture')).toBeVisible()
  await expect.poll(() => page.evaluate(i => window.features?.[i] || 0, Metric.mid)).toBeGreaterThan(0.5)
  expect(await page.evaluate(() => window.connections)).toEqual([await page.evaluate(() => AudioWorkletNode.name)])
  await button(page, 'Hide controls').click()
  await expect(button(page, 'End capture')).toBeVisible()
  await page.keyboard.press('h')
  await choose(page, 'Demo track')
  expect(await page.evaluate(() => window.stopped?.readyState)).toBe('ended')
  await choose(page, 'Microphone')
  await expect(button(page, 'Stop capture')).toBeVisible()
  await page.evaluate(() => window.stopped?.dispatchEvent(new Event('ended')))
  await expect(button(page, 'End capture')).toHaveCount(0)
  expect(await page.evaluate(() => window.stopped?.readyState)).toBe('ended')
})

test('lost WebGL context offers recovery on a fresh canvas', async ({ page }) => {
  await load(page)
  await page.locator('canvas').evaluate(e => (e as HTMLCanvasElement)
    .getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext())
  await button(page, 'Retry with WebGL2').click()
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'WebGL2')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test.describe('touch layout', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 })
  test('touch controls, rotation and the persistent canvas', async ({ page }) => {
    await load(page)
    const canvas = page.locator('canvas')
    const first = await canvas.elementHandle()
    await button(page, 'Settings').tap()
    await button(page, 'Eco').tap()
    await expect(canvas).toHaveAttribute('width', '375')
    await page.getByRole('slider', { name: 'Sensitivity' }).fill('152')
    await page.getByRole('slider', { name: 'Visual offset' }).fill('-44')
    await page.keyboard.press('Escape')
    await button(page, 'Play').tap()
    await expect(button(page, 'Pause')).toBeVisible()
    await page.setViewportSize({ width: 812, height: 375 })
    await expect(canvas).toHaveAttribute('height', '375')
    expect(await first?.evaluate(e => e.isConnected)).toBe(true)
    await button(page, 'Hide controls').tap()
    await expect(button(page, 'Pause')).toBeHidden()
    await canvas.tap()
    await button(page, 'Pause').tap()
    await expect(button(page, 'Play')).toBeVisible()
  })
})

test('falls back automatically without WebGPU and handles fully unavailable graphics', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  await page.goto('./')
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'WebGL2')
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, that, args) {
        if (args[0] === 'webgl2') return null
        return Reflect.apply(target, that, args)
      },
    })
  })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Graphics interrupted')
  await expect(button(page, 'Retry with WebGL2')).toBeEnabled()
})

test('late permission grants are released after cancellation', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const stream = ctx.createMediaStreamDestination().stream
      window.stopped = stream.getAudioTracks()[0]
      await new Promise(resolve => window.addEventListener('grant', resolve, { once: true }))
      return stream
    }
  })
  await load(page)
  await choose(page, 'Microphone')
  await button(page, 'Cancel').click()
  await page.evaluate(() => window.dispatchEvent(new Event('grant')))
  await expect.poll(() => page.evaluate(() => window.stopped?.readyState)).toBe('ended')
  await expect(button(page, 'Play')).toBeVisible()
})
