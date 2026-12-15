import { expect, test, type Page } from '@playwright/test'
import { Metric } from '../src/audio/metrics'

declare global {
  interface Window {
    features?: Float32Array
    workletUrl: string
    analyzer: AudioWorkletNode
    tone: OscillatorNode
    stream: MediaStream
    requests: DisplayMediaStreamOptions[]
    response: 'deny' | 'no-audio' | 'browser' | 'window' | 'monitor' | 'defer'
    connections: boolean[]
  }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const share = (page: Page) => button(page, 'Share system audio')
const stop = (page: Page) => button(page, 'Stop sharing system audio')
const level = (page: Page, name: string) => page.getByRole('meter', { name }).evaluate(m => (m as HTMLMeterElement).value)

async function load(page: Page, webgpu = false) {
  await page.addInitScript(() => {
    window.requests = []
    window.response = 'monitor'
    window.connections = []
    const addModule = Worklet.prototype.addModule
    Worklet.prototype.addModule = function (url, options) {
      window.workletUrl = String(url)
      return addModule.call(this, url, options)
    }
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(ctx, name, options)
        window.analyzer = this
        this.port.addEventListener('message', event => { window.features = event.data })
      }
    }
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(target, that, args) {
        if (that instanceof MediaStreamAudioSourceNode) window.connections.push(args[0] === window.analyzer)
        return Reflect.apply(target, that, args)
      },
    })
    // Supply real tracks to the production graph without using a device or speakers.
    navigator.mediaDevices.getDisplayMedia = async options => {
      if (!navigator.userActivation.isActive) throw new DOMException('Gesture required', 'InvalidStateError')
      window.requests.push(options!)
      const response = window.response
      if (response === 'deny') throw new DOMException('Denied', 'NotAllowedError')
      const stream = window.stream = document.createElement('canvas').captureStream(0)
      stream.getVideoTracks()[0].getSettings = () => ({
        displaySurface: response === 'browser' || response === 'window' ? response : 'monitor',
      })
      if (response === 'no-audio') return stream
      const ctx = new AudioContext()
      const tone = window.tone = ctx.createOscillator()
      const destination = ctx.createMediaStreamDestination()
      tone.frequency.value = 48
      tone.connect(destination)
      tone.start()
      stream.addTrack(destination.stream.getAudioTracks()[0])
      if (response === 'defer') await new Promise(resolve => window.addEventListener('grant', resolve, { once: true }))
      return stream
    }
  })
  await page.goto(webgpu ? './' : './?backend=webgl')
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', webgpu ? 'WebGPU' : 'WebGL2')
  await expect(page.locator('pre, audio, input[type=file]')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(share(page)).toBeEnabled()
  expect(await page.evaluate(() => window.requests)).toEqual([])
}

test('WebGPU separates system bass from highs with no output or off-site requests', async ({ page }) => {
  const errors: string[] = [], urls: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('request', request => urls.push(request.url()))
  await load(page, true)
  await share(page).click()
  await expect(stop(page)).toBeVisible()
  expect(await page.evaluate(() => window.requests)).toMatchObject([{
    video: { displaySurface: 'monitor' }, systemAudio: 'include', audio: { suppressLocalAudioPlayback: false },
  }])
  expect(await page.evaluate(() => window.stream.getVideoTracks()[0].readyState)).toBe('ended')
  expect(await page.evaluate(() => window.connections)).toEqual([true])
  expect(await page.evaluate(() => window.analyzer.numberOfOutputs)).toBe(0)
  await expect.poll(() => level(page, 'Bass')).toBeGreaterThan(15)
  await expect.poll(() => level(page, 'Highs')).toBeLessThan(3)
  await page.evaluate(() => { window.tone.frequency.value = 8000 })
  await expect.poll(() => level(page, 'Highs')).toBeGreaterThan(15)
  await expect.poll(() => level(page, 'Bass')).toBeLessThan(3)
  await expect.poll(() => page.evaluate(i => window.features?.[i], Metric.punch)).toBeLessThan(0.1)
  expect(await page.evaluate(() => window.workletUrl)).toMatch(/audio-visualizer\/assets\/analysis\.worklet-.*\.js/)
  expect(urls.every(url => url.startsWith('blob:') || url.startsWith('http://127.0.0.1:4197/'))).toBe(true)
  await button(page, 'Zoom in').click()
  await expect(page.locator('canvas')).toHaveAttribute('data-exploring', '')
  await expect.poll(() => level(page, 'Highs')).toBeGreaterThan(15)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('WebGL2 keeps Stop available when hidden, cleans up and handles external termination', async ({ page }) => {
  await load(page)
  await page.keyboard.press('Space')
  await expect.poll(() => level(page, 'Bass')).toBeGreaterThan(15)
  await button(page, 'Hide controls').click()
  await expect(button(page, 'Settings')).toBeHidden()
  await stop(page).click()
  await expect(share(page)).toBeVisible()
  expect(await page.evaluate(() => window.stream.active)).toBe(false)
  expect(await page.evaluate(() => window.analyzer.context.state)).toBe('closed')
  await expect.poll(() => level(page, 'Bass')).toBe(0)
  await share(page).click()
  await expect(stop(page)).toBeVisible()
  await page.evaluate(() => window.stream.getAudioTracks()[0].dispatchEvent(new Event('ended')))
  await expect(share(page)).toBeVisible()
  expect(await page.evaluate(() => window.stream.active)).toBe(false)
})

test('the live bars follow low and high tones, then restore the idle display', async ({ page }) => {
  await load(page)
  const measure = await page.evaluateHandle(() => {
    const canvas = document.querySelector('canvas')!
    const ctx = new OffscreenCanvas(240, 160).getContext('2d')!
    return () => new Promise<number[]>(resolve => requestAnimationFrame(() => {
      ctx.drawImage(canvas, 0, 0, 240, 160)
      const pixels = ctx.getImageData(0, 0, 240, 160)
      const lit = [0, 0]
      for (let i = 0; i < pixels.data.length; i += 4) {
        const side = i % (240 * 4) < 120 * 4 ? 0 : 1
        if (pixels.data[i] > 100 || pixels.data[i + 1] > 100) lit[side]++
      }
      resolve(lit)
    }))
  })
  const image = () => page.screenshot({ clip: { x: 60, y: 140, width: 820, height: 300 } })
  const idle = await image()
  await share(page).click()
  await expect.poll(() => level(page, 'Bass')).toBeGreaterThan(15)
  await expect.poll(async () => {
    const [left, right] = await measure.evaluate(read => read())
    return left - 2 * right
  }).toBeGreaterThan(200)
  await page.evaluate(() => { window.tone.frequency.value = 8000 })
  await expect.poll(() => level(page, 'Highs')).toBeGreaterThan(15)
  await expect.poll(async () => {
    const [left, right] = await measure.evaluate(read => read())
    return right - 2 * left
  }).toBeGreaterThan(200)
  await stop(page).click()
  await expect.poll(async () => (await image()).equals(idle)).toBe(true)
})

test('wheel, drag, keyboard and reset expose and restore the 3D spectrum', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await load(page)
  const canvas = page.locator('canvas')
  const image = () => page.screenshot({ clip: { x: 160, y: 140, width: 600, height: 300 } })
  const front = await image()
  await page.mouse.move(470, 315)
  await page.mouse.wheel(0, -240)
  await expect(canvas).toHaveAttribute('data-exploring', '')
  const zoomed = await image()
  expect(zoomed.equals(front)).toBe(false)
  await page.mouse.down()
  await page.mouse.move(260, 240, { steps: 4 })
  await page.mouse.up()
  expect((await image()).equals(zoomed)).toBe(false)
  await button(page, 'Reset view').click()
  await expect(canvas).not.toHaveAttribute('data-exploring')
  expect((await image()).equals(front)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect(canvas).toHaveAttribute('data-exploring', '')
  await page.keyboard.press('0')
  await expect(canvas).not.toHaveAttribute('data-exploring')
  await page.keyboard.press('-')
  await expect(canvas).toHaveAttribute('data-exploring', '')
  await page.keyboard.press('=')
  await expect(canvas).not.toHaveAttribute('data-exploring')
})

test('denial, missing audio and wrong surfaces release tracks and allow retry', async ({ page }) => {
  await load(page)
  for (const response of ['deny', 'no-audio', 'browser', 'window'] as const) {
    await page.evaluate(value => { window.response = value }, response)
    await share(page).click()
    const message = response === 'deny' ? /denied/i : response === 'no-audio' ? /no audio/i : /entire screen/i
    await expect(page.getByRole('alert')).toContainText(message)
    if (response !== 'deny') expect(await page.evaluate(() => window.stream.active)).toBe(false)
  }
  await page.evaluate(() => { window.response = 'monitor' })
  await share(page).click()
  await expect(stop(page)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('unavailable display capture explains why sharing is disabled', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { value: undefined }))
  await page.goto('./?backend=webgl')
  await expect(share(page)).toBeDisabled()
  await expect(page.getByRole('status')).toContainText('unavailable')
})

test('cancellation releases late grants without affecting the next share', async ({ page }) => {
  await load(page)
  await page.evaluate(() => { window.response = 'defer' })
  await share(page).click()
  await button(page, 'Cancel sharing request').click()
  const previous = await page.evaluateHandle(() => window.stream)
  await page.evaluate(() => { window.response = 'monitor' })
  await share(page).click()
  await expect(stop(page)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('grant')))
  await expect.poll(() => previous.evaluate(stream => stream.active)).toBe(false)
  expect(await page.evaluate(() => window.stream.active)).toBe(true)
  await expect.poll(() => level(page, 'Bass')).toBeGreaterThan(15)
})

test('backgrounding disconnects the worklet, then resumes without asking again', async ({ page }) => {
  await load(page)
  await share(page).click()
  await expect.poll(() => level(page, 'Bass')).toBeGreaterThan(15)
  const visibility = (hidden: boolean) => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { value, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  const previous = await page.evaluateHandle(() => window.analyzer)
  await visibility(true)
  expect(await page.evaluate(() => window.stream.active)).toBe(true)
  await visibility(false)
  expect(await previous.evaluate(node => node !== window.analyzer)).toBe(true)
  expect(await page.evaluate(() => window.requests.length)).toBe(1)
  await page.evaluate(() => { window.tone.frequency.value = 1000 })
  await expect.poll(() => level(page, 'Mids')).toBeGreaterThan(15)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await expect(share(page)).toBeVisible()
  expect(await page.evaluate(() => window.stream.active)).toBe(false)
})

test('processor failure cleans up the share and explains how to restart', async ({ page }) => {
  await load(page)
  await share(page).click()
  await expect(stop(page)).toBeVisible()
  await page.evaluate(() => window.analyzer.dispatchEvent(new Event('processorerror')))
  await expect(page.getByRole('alert')).toContainText('analysis stopped')
  expect(await page.evaluate(() => window.stream.active)).toBe(false)
  await expect(share(page)).toBeEnabled()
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
    await expect(page.getByRole('slider')).toHaveCount(3)
    await expect(page.getByText('Graphics quality')).toHaveCount(0)
    await expect(page.getByText('Visual delay')).toHaveCount(0)
    await page.getByRole('slider', { name: 'Sensitivity' }).fill('152')
    await page.getByRole('slider', { name: 'Attack' }).fill('2')
    await page.getByRole('slider', { name: 'Release' }).fill('160')
    await page.keyboard.press('Escape')
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
      { x: 140, y: 360, id: 1 }, { x: 220, y: 360, id: 2 },
    ] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [
      { x: 90, y: 360, id: 1 }, { x: 270, y: 360, id: 2 },
    ] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(canvas).toHaveAttribute('data-exploring', '')
    await button(page, 'Reset view').tap()
    await expect(canvas).not.toHaveAttribute('data-exploring')
    await share(page).tap()
    await expect(stop(page)).toBeVisible()
    await page.setViewportSize({ width: 640, height: 320 })
    await expect.poll(() => canvas.evaluate(e => e.clientHeight)).toBe(320)
    expect(await first?.evaluate(e => e.isConnected)).toBe(true)
    await button(page, 'Settings').tap()
    await stop(page).tap({ trial: true })
    await page.keyboard.press('Escape')
    await button(page, 'Hide controls').tap()
    await expect(button(page, 'Settings')).toBeHidden()
    await expect(stop(page)).toBeVisible()
    await canvas.tap()
    await expect(button(page, 'Settings')).toBeVisible()
    await stop(page).tap()
    await expect(share(page)).toBeVisible()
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
