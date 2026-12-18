import { expect, test, type Page } from '@playwright/test'
import { Metric } from '../src/audio/metrics'

declare global {
  interface Window {
    microphoneRequests: MediaStreamConstraints[]
    screenRequests: number
    microphone: MediaStream
    source: OscillatorNode
    grant: 'allow' | 'deny' | 'wait' | 'empty'
  }
}

const mic = (page: Page) => page.getByRole('button', { name: 'Use microphone' })
const stop = (page: Page) => page.getByRole('button', { name: 'Stop microphone' })

// Run WebKit's real zero-output worklet and MediaStream graph. Only the
// permission methods are replaced. A synthetic source never reaches speakers.
async function load(page: Page) {
  await page.addInitScript(() => {
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(ctx, name, options)
        this.port.addEventListener('message', event => { window.features = event.data })
      }
    }
    window.grant = 'allow'
    window.screenRequests = 0
    window.microphoneRequests = []
    MediaDevices.prototype.getDisplayMedia = async () => {
      window.screenRequests++
      throw new Error('Screen capture cannot provide iOS system audio')
    }
    MediaDevices.prototype.getUserMedia = async constraints => {
      window.microphoneRequests.push(constraints!)
      if (window.grant === 'deny') throw new DOMException('Denied', 'NotAllowedError')
      if (window.grant === 'empty') return new MediaStream()
      const ctx = new AudioContext()
      const destination = ctx.createMediaStreamDestination()
      const tone = window.source = ctx.createOscillator()
      tone.frequency.value = 90
      tone.connect(destination)
      tone.start()
      const stream = window.microphone = destination.stream
      const permission = window.grant === 'wait'
        ? new Promise(resolve => window.addEventListener('allow', resolve, { once: true }))
        : undefined
      await Promise.all([ctx.resume(), permission])
      return stream
    }
  })
  await page.goto('./?backend=webgl')
  await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'WebGL2')
  await expect(mic(page)).toBeEnabled()
}

test('iPhone uses microphone only on request, analyzes live audio and always offers Stop', async ({ page }) => {
  await load(page)
  await expect(page.getByRole('status')).toContainText('nearby sound')
  await expect(page.getByRole('button', { name: 'Share system audio' })).toHaveCount(0)
  expect(await page.evaluate(() => window.microphoneRequests)).toEqual([])
  await mic(page).tap()
  await expect(stop(page)).toBeVisible()
  const level = (index: number) => page.evaluate(i => window.features?.[i], index)
  await expect.poll(() => level(Metric.bass)).toBeGreaterThan(0.7)
  await page.evaluate(() => { window.source.frequency.value = 8000 })
  await expect.poll(() => level(Metric.treble)).toBeGreaterThan(0.7)
  await expect.poll(() => level(Metric.bass)).toBeLessThan(0.15)
  expect(await page.evaluate(() => window.microphoneRequests)).toMatchObject([{
    video: false, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  }])
  expect(await page.evaluate(() => window.screenRequests)).toBe(0)
  await page.getByRole('button', { name: 'Hide controls' }).tap()
  await expect(stop(page)).toContainText('Microphone')
  await stop(page).tap()
  await expect(mic(page)).toBeVisible()
  expect(await page.evaluate(() => window.microphone.getAudioTracks()[0].readyState)).toBe('ended')
})

test('microphone denial, missing audio, cancellation and a late grant release the input', async ({ page }) => {
  await load(page)
  for (const grant of ['deny', 'empty'] as const) {
    await page.evaluate(value => { window.grant = value }, grant)
    await mic(page).tap()
    await expect(page.getByRole('alert')).toContainText(grant === 'deny' ? /microphone permission denied/i : /no live microphone/i)
    await expect(mic(page)).toBeEnabled()
  }
  await page.evaluate(() => { window.grant = 'wait' })
  await mic(page).tap()
  await page.getByRole('button', { name: 'Cancel microphone request' }).tap()
  await expect(mic(page)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('allow')))
  await expect.poll(() => page.evaluate(() => window.microphone.active)).toBe(false)
  expect(await page.evaluate(() => window.screenRequests)).toBe(0)
})

test('desktop-style iPad identification and an unavailable microphone avoid the screen picker', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      userAgent: { value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15' },
      platform: { value: 'MacIntel' },
      maxTouchPoints: { value: 5 },
    })
    Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: undefined })
  })
  await page.goto('./?backend=webgl')
  await expect(mic(page)).toBeDisabled()
  await expect(page.getByRole('status')).toContainText('Microphone capture is unavailable')
})

test('Afterglow keeps its live microphone and stop control through a rotation', async ({ page }) => {
  await load(page)
  await mic(page).tap()
  await page.getByRole('button', { name: 'Settings' }).tap()
  await page.getByRole('combobox', { name: 'Visualization' }).selectOption('afterglow')
  await page.getByRole('slider', { name: 'Bass punch' }).fill('130')
  await page.getByRole('button', { name: /Preview kick/ }).tap()
  await page.getByRole('button', { name: 'Hide controls' }).tap()
  await expect(page.locator('canvas')).toHaveAccessibleName(/Afterglow/)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(() => page.locator('canvas').evaluate(c => c.clientWidth)).toBe(844)
  await expect(stop(page)).toBeInViewport()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await stop(page).tap()
  await expect(mic(page)).toBeVisible()
  expect(await page.evaluate(() => window.microphone.active)).toBe(false)
})

test('retro presets keep native controls and a working stop button in both orientations', async ({ page }) => {
  await load(page)
  await mic(page).tap()
  for (const mode of ['undertow', 'depth-charge', 'parallax', 'supercoil']) {
    await page.locator('.picker').selectOption(mode)
    await buttonSettings()
    await page.getByText('Pixels & color').tap()
    await page.getByRole('combobox', { name: 'Internal resolution' }).selectOption('192')
    for (const width of [844, 390]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 844 })
      await expect.poll(() => page.locator('canvas').evaluate(el => {
        const c = el as HTMLCanvasElement
        return Math.min(c.width, c.height)
      })).toBe(192)
      await expect(stop(page)).toBeInViewport()
    }
    await buttonSettings()
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  await stop(page).tap()
  await expect(mic(page)).toBeVisible()
  function buttonSettings() {
    return page.getByRole('button', { name: 'Settings', exact: true }).tap()
  }
})
