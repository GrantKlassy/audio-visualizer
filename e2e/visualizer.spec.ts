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
const level = (page: Page, index: number) => page.evaluate(i => window.features?.[i], index)

async function load(page: Page, webgpu = false, spectrum = true) {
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
  const params = new URLSearchParams()
  if (!webgpu) params.set('backend', 'webgl')
  if (spectrum) params.set('visualization', 'spectrum')
  await page.goto('./?' + params)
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
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
  await expect.poll(() => level(page, Metric.treble)).toBeLessThan(0.15)
  await page.evaluate(() => { window.tone.frequency.value = 8000 })
  await expect.poll(() => level(page, Metric.treble)).toBeGreaterThan(0.75)
  await expect.poll(() => level(page, Metric.bass)).toBeLessThan(0.15)
  await expect.poll(() => page.evaluate(i => window.features?.[i], Metric.punch)).toBeLessThan(0.1)
  expect(await page.evaluate(() => window.workletUrl)).toMatch(/audio-visualizer\/assets\/analysis\.worklet-.*\.js/)
  const origin = new URL(page.url()).origin
  expect(urls.every(url => url.startsWith('blob:') || new URL(url).origin === origin)).toBe(true)
  await page.keyboard.press('=')
  await expect(page.locator('canvas')).toHaveAttribute('data-exploring', '')
  await expect.poll(() => level(page, Metric.treble)).toBeGreaterThan(0.75)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('WebGL2 keeps Stop available when hidden, cleans up and handles external termination', async ({ page }) => {
  await load(page)
  await page.keyboard.press('Space')
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
  await button(page, 'Hide controls').click()
  await expect(button(page, 'Settings')).toBeHidden()
  await stop(page).click()
  await expect(share(page)).toBeVisible()
  expect(await page.evaluate(() => window.stream.active)).toBe(false)
  expect(await page.evaluate(() => window.analyzer.context.state)).toBe('closed')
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
    const ctx = new OffscreenCanvas(480, 320).getContext('2d')!
    return (hz: number) => new Promise<boolean>(resolve => requestAnimationFrame(() => {
      ctx.drawImage(canvas, 0, 0, 480, 320)
      const pixels = ctx.getImageData(0, 0, 480, 320).data
      const target = Math.log(hz / 14) / Math.log(24000 / 14)
      let lit = 0, outside = 0, tallest = 0
      for (let x = 0; x < 480; x++) {
        const fraction = (x / 480 - 0.06) / 0.88
        let height = 0
        for (let y = 0; y < 320; y++) {
          const i = (y * 480 + x) * 4
          if (pixels[i] > 100 || pixels[i + 1] > 100) height++
        }
        if (Math.abs(fraction - target) < 0.075) {
          lit += height
          tallest = Math.max(tallest, height)
        } else outside += height
      }
      resolve(tallest > 85 && lit > 300 && lit > 2 * outside)
    }))
  })
  const image = () => page.screenshot({ clip: { x: 60, y: 140, width: 820, height: 300 } })
  const idle = await image()
  await share(page).click()
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
  await expect.poll(() => measure.evaluate(read => read(48))).toBe(true)
  await page.evaluate(() => { window.tone.frequency.value = 8000 })
  await expect.poll(() => level(page, Metric.treble)).toBeGreaterThan(0.75)
  await expect.poll(() => measure.evaluate(read => read(8000))).toBe(true)
  await stop(page).click()
  await expect.poll(async () => (await image()).equals(idle)).toBe(true)
})

test('live settings retune the spectrum and switch to Afterglow without a new share', async ({ page }) => {
  await load(page, true)
  const slider = (name: string) => page.getByRole('slider', { name, exact: true })
  const edit = (name: string) => page.getByRole('spinbutton', { name: name + ' value' })
  const mode = page.getByRole('combobox', { name: 'Visualization' })
  const canvas = await page.locator('canvas').elementHandle()
  await share(page).click()
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
  const analyzer = await page.evaluateHandle(() => window.analyzer)
  const peak = () => page.evaluate(start => {
    const bins = window.features!.subarray(start)
    return bins.indexOf(Math.max(...bins))
  }, Metric.spectrum)
  await button(page, 'Settings').click()
  await expect(slider('Sensitivity')).toHaveValue('125')
  await page.getByText('Audio response').click()
  await expect(slider('Attack')).toHaveValue('1')
  await expect(slider('Release')).toHaveValue('20')
  await expect(slider('Bars')).toHaveValue('96')
  await edit('Release').fill('1')
  await expect(slider('Release')).toHaveValue('1')
  await expect(slider('Bars')).toHaveAttribute('min', '2')
  await edit('Bars').fill('200')
  await expect(mode).toHaveValue('spectrum')
  await expect(slider('Bars')).toHaveValue('200')
  await expect.poll(peak).toBeGreaterThan(29)
  await expect.poll(peak).toBeLessThan(38)
  await edit('Min frequency').fill('12')
  await edit('Max frequency').fill('192')
  await expect(page.locator('.scale span').first()).toHaveText('12')
  await expect(page.locator('.scale span').last()).toHaveText('192')
  await expect.poll(peak).toBeGreaterThan(91)
  await expect.poll(peak).toBeLessThan(109)
  await mode.selectOption('afterglow')
  await expect(slider('Bars')).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveAccessibleName(/Afterglow/)
  await expect(edit('Min frequency')).toHaveCount(0)
  await mode.selectOption('spectrum')
  await expect(slider('Bars')).toHaveValue('200')
  await expect(edit('Min frequency')).toHaveValue('12')
  await expect(edit('Max frequency')).toHaveValue('192')
  await page.getByText('Audio response').click()
  await expect(slider('Release')).toHaveValue('1')
  await edit('Max frequency').fill('32000')
  await expect(page.locator('.scale span').last()).toHaveText('32K')
  await expect.poll(() => page.evaluate(i => window.features![i], Metric.maxHz)).toBe(32000)
  await slider('Max frequency').press('End')
  await expect(edit('Max frequency')).toHaveValue('96000')
  await expect(page.locator('.scale span').last()).toHaveText('96K')
  await expect.poll(() => page.evaluate(i => window.features![i], Metric.maxHz)).toBe(96000)
  await slider('Bass punch').fill('0')
  await slider('Bar gap').fill('32')
  await slider('3D history speed').fill('175')
  await button(page, 'Reset All Settings').click()
  await expect(slider('Release')).toHaveValue('20')
  await expect(slider('Bars')).toHaveValue('96')
  await expect(edit('Min frequency')).toHaveValue('14')
  await expect(edit('Max frequency')).toHaveValue('24000')
  await expect.poll(peak).toBeLessThan(38)
  expect(await analyzer.evaluate(node => node === window.analyzer)).toBe(true)
  expect(await canvas?.evaluate(element => element.isConnected)).toBe(true)
  expect(await page.evaluate(() => window.requests.length)).toBe(1)
  expect(await page.evaluate(() => window.connections)).toEqual([true])
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(stop(page)).toBeVisible()
})

test('the canvas draws exactly the requested number of live bar slots', async ({ page }) => {
  await load(page)
  await share(page).click()
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
  await button(page, 'Settings').click()
  await page.getByRole('slider', { name: 'Bar gap' }).fill('50')
  const count = () => page.locator('canvas').evaluate(element => new Promise<number>(resolve => {
    const canvas = element as HTMLCanvasElement
    const { width, height } = canvas
    const ctx = new OffscreenCanvas(width, 16).getContext('2d')!
    requestAnimationFrame(() => {
      // Both lit and unlit cells have a visible face, with a black gap in between.
      ctx.drawImage(canvas, 0, Math.floor(height * 0.4), width, 16, 0, 0, width, 16)
      const pixels = ctx.getImageData(0, 0, width, 16).data
      let bars = 0, last = false
      for (let x = 0; x < width; x++) {
        let face = false
        for (let y = 0; y < 16; y++) {
          if (pixels[(y * width + x) * 4 + 1] > 5) face = true
        }
        if (face && !last) bars++
        last = face
      }
      resolve(bars)
    })
  }))
  for (const bars of [96, 2, 37, 199, 200]) {
    await page.getByRole('slider', { name: 'Bars', exact: true }).fill(String(bars))
    await expect.poll(count).toBe(bars)
  }
})

test('right-drag pans the flat and rotated views without opening a menu', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await load(page)
  const canvas = page.locator('canvas')
  const image = () => page.screenshot({ clip: { x: 160, y: 140, width: 600, height: 300 } })
  const front = await image()
  expect(await canvas.evaluate(el => el.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true })))).toBe(false)
  for (const zoomed of [false, true]) {
    if (zoomed) await page.keyboard.press('=')
    const before = await image()
    await page.mouse.move(470, 315)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(570, 365, { steps: 4 })
    await page.mouse.up({ button: 'right' })
    await expect(canvas).toHaveAttribute('data-exploring', '')
    await expect.poll(async () => (await image()).equals(before)).toBe(false)
    await page.keyboard.press('0')
    await expect.poll(async () => (await image()).equals(front)).toBe(true)
  }
  await page.keyboard.press('Shift+ArrowRight')
  await expect(canvas).toHaveAttribute('data-exploring', '')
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
  await canvas.dblclick()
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
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
})

test('backgrounding disconnects the worklet, then resumes without asking again', async ({ page }) => {
  await load(page)
  await share(page).click()
  await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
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
  await expect.poll(() => level(page, Metric.mid)).toBeGreaterThan(0.75)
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
    await page.getByText('Audio response').tap()
    await expect(page.getByRole('slider')).toHaveCount(11)
    await expect(page.getByText('Rendering')).toHaveCount(1)
    await expect(page.getByRole('group', { name: 'View controls' })).toHaveCount(0)
    await page.getByRole('slider', { name: 'Sensitivity', exact: true }).fill('152')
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
    await canvas.tap()
    await canvas.tap()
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

for (const backend of ['WebGPU', 'WebGL2']) {
  test(backend + ' draws Afterglow from the same live worklet and returns to the LED scene', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    await load(page, backend === 'WebGPU')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await share(page).click()
    await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
    const original = await page.evaluateHandle(() => window.analyzer)
    const canvas = page.locator('canvas')
    const settings = button(page, 'Settings')
    const mode = page.getByRole('combobox', { name: 'Visualization' })
    await settings.click()
    await mode.selectOption('afterglow')
    await expect(canvas).toHaveAccessibleName(/Afterglow/)
    await expect(page.getByRole('checkbox', { name: /Allow full motion/ })).not.toBeChecked()
    await expect(page.locator('.scale')).toHaveCount(0)
    await page.getByText('Motion & detail').click()
    await page.getByRole('slider', { name: 'Detail' }).fill('55')
    await page.getByRole('slider', { name: 'Camera travel' }).fill('0')
    await page.keyboard.press('Escape')

    // Hold the automatic camera still and sample the rendered surface.
    // Only the test reads pixels. Check the cool lip and warm inner folds.
    const measure = await page.evaluateHandle(() => {
      const canvas = document.querySelector('canvas')!
      const ctx = new OffscreenCanvas(240, 160).getContext('2d')!
      let reference: Uint8ClampedArray | undefined
      return () => new Promise<boolean>(resolve => requestAnimationFrame(() => {
        ctx.drawImage(canvas, 0, 0, 240, 160)
        const pixels = ctx.getImageData(0, 0, 240, 160).data
        let blue = 0, pink = 0, changed = 0
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 2] > 90 && pixels[i + 2] > 1.6 * pixels[i]) blue++
          if (pixels[i] > 90 && pixels[i] > 1.6 * pixels[i + 1] && pixels[i + 2] > 40) pink++
          if (reference && Math.abs(reference[i + 2] - pixels[i + 2]) > 40) changed++
        }
        const visible = pink > 50 && blue > 800
        const different = !reference || changed > 500
        if (visible && !reference) reference = pixels
        resolve(visible && different)
      }))
    })
    await expect.poll(() => measure.evaluate(read => read())).toBe(true)
    await page.evaluate(() => { window.tone.frequency.value = 8000 })
    await expect.poll(() => level(page, Metric.treble)).toBeGreaterThan(0.75)
    await expect.poll(() => measure.evaluate(read => read())).toBe(true)
    await page.keyboard.press('h')
    await expect(settings).toBeHidden()
    await expect(stop(page)).toBeVisible()
    await page.keyboard.press('h')
    await settings.click()
    await mode.selectOption('spectrum')
    await expect(canvas).toHaveAccessibleName(/Frequency spectrum/)
    await expect(page.locator('.scale span').first()).toBeVisible()
    expect(await original.evaluate(node => node === window.analyzer)).toBe(true)
    expect(await page.evaluate(() => window.connections)).toEqual([true])
    await stop(page).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('Afterglow opens cleanly and a silent kick moves the rendered sculpture on its first frame', async ({ page }) => {
  await load(page, true, false)
  const picker = page.getByRole('combobox', { name: 'Visualization' })
  await expect(picker).toHaveValue('spectrum')
  await expect(picker.locator('option')).toHaveText(['Spectrum', 'Afterglow', 'Undertow', 'Depth Charge', 'Parallax', 'Supercoil'])
  await picker.selectOption('afterglow')
  await expect(page.locator('meter, .bands')).toHaveCount(0)
  await button(page, 'Settings').click()
  const slider = (name: string) => page.getByRole('slider', { name, exact: true })
  await expect(slider('Kick decay')).toHaveValue('190')
  await expect(page.getByText('Afterglow debug')).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: /Allow full motion/ })).toHaveCount(0)
  await page.getByText('Audio response').click()
  await slider('Kick threshold').fill('20')
  await slider('Camera shake').fill('0')
  await slider('Shockwave').fill('0')
  await page.getByText('Motion & detail').click()
  await slider('Flow speed').fill('0')
  await slider('Camera travel').fill('0')
  await page.getByText('Light & waveform').click()
  await page.getByRole('combobox', { name: 'Palette' }).selectOption('0')
  await page.keyboard.press('Escape')
  // Measure the same pose before, at the first frame after K, and at rest.
  // Use the second moment of luminous pixels to distinguish expansion from a flash.
  const radii = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas')!
    const ctx = new OffscreenCanvas(240, 160).getContext('2d')!
    const sample = () => new Promise<number>(resolve => requestAnimationFrame(() => {
      ctx.drawImage(canvas, 0, 0, 240, 160)
      const data = ctx.getImageData(0, 0, 240, 160).data
      let spread = 0, lit = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 2] < 100) continue
        const x = (i / 4) % 240 - 120, y = Math.floor(i / 960) - 80
        spread += x * x + y * y
        lit++
      }
      resolve(Math.sqrt(spread / lit))
    }))
    await new Promise(resolve => setTimeout(resolve, 1000))
    const baseline = await sample()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }))
    const hit = await sample()
    await new Promise(resolve => setTimeout(resolve, 1100))
    return [baseline, hit, await sample()]
  })
  expect(radii[1]).toBeGreaterThan(radii[0] * 1.12)
  expect(Math.abs(radii[2] - radii[0])).toBeLessThan(2)
  await button(page, 'Settings').click()
  await button(page, 'Reset All Settings').click()
  await expect(slider('Kick threshold')).toHaveValue('30')
  await expect(slider('Camera shake')).toHaveValue('100')
  await expect(slider('Shockwave')).toHaveValue('100')
  await expect(page.getByRole('combobox', { name: 'Palette' })).toHaveValue('-1')
  expect(await page.evaluate(() => window.requests)).toEqual([])
  await page.keyboard.press('[')
  await expect(picker).toHaveValue('spectrum')
  await page.keyboard.press(']')
  await expect(picker).toHaveValue('afterglow')
})

test('existing defaults upgrade once while custom settings survive', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('audio-visualizer.v1.analysis', JSON.stringify({ minHz: 10, maxHz: 20000, master: 132 }))
    localStorage.setItem('audio-visualizer.v1.undertow', JSON.stringify({ resolution: 240, cycle: 100, spin: 37 }))
    localStorage.setItem('audio-visualizer.v1.depth-charge', JSON.stringify({ resolution: 384, tension: 140 }))
  })
  await load(page)
  const slider = (name: string) => page.getByRole('slider', { name, exact: true })
  const edit = (name: string) => page.getByRole('spinbutton', { name: name + ' value' })
  const resolution = page.getByRole('combobox', { name: 'Internal resolution' })
  await button(page, 'Settings').click()
  await expect(edit('Min frequency')).toHaveValue('14')
  await expect(edit('Max frequency')).toHaveValue('24000')
  await page.getByText('Audio response').click()
  await expect(slider('Master sensitivity')).toHaveValue('132')
  await edit('Min frequency').fill('10')
  await edit('Max frequency').fill('20000')
  await page.locator('.picker').selectOption('undertow')
  await page.getByText('Pixels & color').click()
  await expect(resolution).toHaveValue('576')
  await expect(slider('Palette speed')).toHaveValue('170')
  await expect(slider('Rotation speed')).toHaveValue('37')
  await page.locator('.picker').selectOption('depth-charge')
  await page.getByText('Pixels & color').click()
  await expect(resolution).toHaveValue('384')
  await expect(slider('Wave speed')).toHaveValue('140')
  await page.reload()
  await button(page, 'Settings').click()
  await expect(edit('Min frequency')).toHaveValue('10')
  await expect(edit('Max frequency')).toHaveValue('20000')
  await button(page, 'Reset Current Visualization').click()
  await expect(edit('Min frequency')).toHaveValue('14')
  await expect(edit('Max frequency')).toHaveValue('24000')
})

test('zooming out resolves finer detail without replacing the canvas', async ({ page }) => {
  await load(page)
  const canvas = page.locator('canvas')
  const original = await canvas.elementHandle()
  const height = () => canvas.evaluate(el => (el as HTMLCanvasElement).height)
  await page.locator('.picker').selectOption('parallax')
  await expect.poll(height).toBe(240)
  await page.mouse.move(470, 315)
  await page.mouse.wheel(0, 175)
  await expect.poll(height).toBe(339)
  await expect(canvas).toHaveCSS('image-rendering', 'auto')
  await page.mouse.wheel(0, 175)
  await expect.poll(height).toBe(480)
  await canvas.click()
  await page.keyboard.press('0')
  await expect.poll(height).toBe(240)
  await expect(canvas).toHaveCSS('image-rendering', 'pixelated')
  expect(await original?.evaluate(el => el.isConnected)).toBe(true)
})

test('settings survive refresh and reset independently while launch stays on Spectrum', async ({ page }) => {
  await load(page, false, false)
  const picker = page.locator('.picker')
  const slider = (name: string) => page.getByRole('slider', { name, exact: true })
  await expect(page.locator('.navigation')).toHaveCount(0)
  await button(page, 'Settings').click()
  await page.getByText('Camera', { exact: true }).click()
  await slider('Zoom sensitivity').fill('137')
  await page.getByText('Audio response').click()
  await slider('Kick threshold').fill('44')
  await slider('Bars').fill('144')
  await picker.selectOption('undertow')
  await slider('Vortex twist').fill('157')
  await page.getByText('Pixels & color').click()
  await page.getByRole('combobox', { name: 'Internal resolution' }).selectOption('192')
  await expect.poll(() => page.locator('canvas').evaluate(el => (el as HTMLCanvasElement).height)).toBe(192)
  await picker.selectOption('depth-charge')
  await expect(slider('Vortex twist')).toHaveCount(0)
  await slider('Wave speed').fill('69')
  await page.reload()
  await expect(picker).toHaveValue('spectrum')
  await button(page, 'Settings').click()
  await expect(slider('Bars')).toHaveValue('144')
  await page.getByText('Camera', { exact: true }).click()
  await expect(slider('Zoom sensitivity')).toHaveValue('137')
  await button(page, 'Reset Global Settings').click()
  await expect(slider('Zoom sensitivity')).toHaveValue('100')
  await expect(slider('Bars')).toHaveValue('144')
  await picker.selectOption('undertow')
  await expect(slider('Vortex twist')).toHaveValue('157')
  await button(page, 'Reset Current Visualization').click()
  await expect(slider('Vortex twist')).toHaveValue('100')
  await picker.selectOption('depth-charge')
  await expect(slider('Wave speed')).toHaveValue('69')
  await button(page, 'Reset All Settings').click()
  await expect(slider('Wave speed')).toHaveValue('100')
  await picker.selectOption('spectrum')
  await expect(slider('Bars')).toHaveValue('96')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

for (const gpu of [true, false]) {
  test((gpu ? 'WebGPU' : 'WebGL2') + ' renders first-frame retro impacts and switches during capture', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await load(page, gpu, false)
    const canvas = page.locator('canvas')
    const original = await canvas.elementHandle()
    const home = { undertow: 576, 'depth-charge': 480, parallax: 240, supercoil: 576 }
    const modes = Object.keys(home) as (keyof typeof home)[]
    for (const mode of modes) {
      await page.locator('.picker').selectOption(mode)
      await button(page, 'Settings').click()
      await page.getByText('Impact & motion').click()
      await page.getByRole('slider', { name: 'Motion speed' }).fill('0')
      await page.keyboard.press('Escape')
      await expect(canvas).toHaveCSS('image-rendering', mode === 'parallax' ? 'pixelated' : 'auto')
      const result = await page.evaluate(async () => {
        const canvas = document.querySelector('canvas')!
        const { width: w, height: h } = canvas
        const ctx = new OffscreenCanvas(w, h).getContext('2d')!
        const frame = () => new Promise<Uint8ClampedArray>(resolve => requestAnimationFrame(() => {
          ctx.drawImage(canvas, 0, 0)
          resolve(ctx.getImageData(0, 0, w, h).data)
        }))
        await frame()
        const before = await frame()
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }))
        const hit = await frame()
        let lit = 0, moved = 0, horizontal = 0, vertical = 0
        for (let i = 0; i < hit.length; i += 4) {
          const was = Math.max(before[i], before[i + 1], before[i + 2]) > 80
          const now = Math.max(hit[i], hit[i + 1], hit[i + 2]) > 80
          if (was) {
            lit++
            const pixel = i / 4
            horizontal += ((pixel % w) / w - 0.5) ** 2
            vertical += (Math.floor(pixel / w) / h - 0.5) ** 2
          }
          if (was !== now) moved++
        }
        return { lit, moved, h, spread: horizontal / vertical }
      })
      expect([Math.min(home[mode], 288), home[mode]]).toContain(result.h)
      // The sea should span the horizon, leaving open space above it.
      // A centered tunnel would spread the light along both axes equally.
      if (mode === 'depth-charge') expect(result.spread).toBeGreaterThan(2)
      expect(result.lit, mode).toBeGreaterThan(500)
      expect(result.moved, mode).toBeGreaterThan(result.lit * 0.25)
    }
    await share(page).click()
    await expect.poll(() => level(page, Metric.bass)).toBeGreaterThan(0.75)
    const node = await page.evaluateHandle(() => window.analyzer)
    for (const mode of [...modes, ...modes, 'spectrum']) {
      await page.locator('.picker').selectOption(mode)
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      await expect(stop(page)).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
    }
    await expect(canvas).toHaveCSS('image-rendering', 'auto')
    expect(await original?.evaluate(el => el.isConnected)).toBe(true)
    expect(await node.evaluate(original => window.analyzer === original)).toBe(true)
    expect(await page.evaluate(() => window.connections)).toEqual([true])
    await stop(page).click()
    expect(errors).toEqual([])
  })
}
