import { afterEach, expect, test, vi } from 'vitest'
import { Camera, Scene, type WebGPURenderer } from 'three/webgpu'
import { Metric } from '../src/audio/metrics'
import { createRenderer } from '../src/graphics/renderer'
import { View } from '../src/graphics/view'
import { visualize } from '../src/graphics/visualizer'

vi.mock('../src/graphics/renderer', () => ({ createRenderer: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function setup() {
  const page = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  vi.stubGlobal('location', { search: '' })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 800, clientHeight: 600, width: 800, height: 600, dataset: {},
  }) as HTMLCanvasElement
  const gpu = {
    backend: {},
    setSize: vi.fn(),
    setAnimationLoop: vi.fn<(frame: ((now: number) => void) | null) => void>(),
    render: vi.fn(),
    dispose: vi.fn(),
  }
  vi.mocked(createRenderer).mockResolvedValue(gpu as unknown as WebGPURenderer)
  const audio = { features: new Float32Array(Metric.count), clock: 1, rate: 48000, live: true }
  const options = {
    sample: vi.fn(() => audio), view: new View(), fail: vi.fn(), showLevels: vi.fn(), stats: null, fallback: false,
  }
  const host = visualize(canvas, options)
  return { host, gpu, page, audio, options }
}

function scene() {
  return { scene: new Scene(), camera: new Camera(), resize: vi.fn(), update: vi.fn(() => false), dispose: vi.fn() }
}

test('distinct presets swap on the next visible frame in one renderer and one audio-time loop', async () => {
  const { host, gpu, page, audio, options } = setup()
  const a = scene(), b = scene()
  const first = vi.fn(() => a), second = vi.fn(() => b), skipped = vi.fn(scene)
  host.select(skipped)
  host.select(first)
  await Promise.resolve()
  const tick = gpu.setAnimationLoop.mock.calls[0][0]!
  tick(10)
  expect(first).toHaveBeenCalledTimes(1)
  expect(gpu.render).toHaveBeenCalledWith(a.scene, a.camera)
  host.select(first)
  tick(20)
  expect(first).toHaveBeenCalledTimes(1)
  expect(gpu.render).toHaveBeenCalledTimes(1)

  page.hidden = true
  host.select(skipped)
  tick(30)
  host.select(second)
  tick(40)
  expect(second).not.toHaveBeenCalled()
  page.hidden = false
  tick(50)
  expect(skipped).not.toHaveBeenCalled()
  expect(a.dispose).toHaveBeenCalledTimes(1)
  expect(b.resize).toHaveBeenCalledWith(800, 600, expect.any(Number))
  expect(b.resize).toHaveBeenCalledBefore(b.update)
  expect(b.update).toHaveBeenCalledWith(0.03, audio, options.view)
  expect(gpu.render).toHaveBeenLastCalledWith(b.scene, b.camera)
  expect(options.sample).toHaveBeenCalledTimes(3)
  expect(options.showLevels).toHaveBeenCalledTimes(3)
  expect(options.showLevels.mock.calls[2][0]).toBe(audio.features)
  expect(createRenderer).toHaveBeenCalledTimes(1)
  expect(gpu.setAnimationLoop).toHaveBeenCalledTimes(1)
  expect(options.fail).not.toHaveBeenCalled()

  host.dispose()
  tick(60)
  expect(gpu.setAnimationLoop).toHaveBeenLastCalledWith(null)
  expect(b.dispose).toHaveBeenCalledTimes(1)
  expect(gpu.dispose).toHaveBeenCalledTimes(1)
  expect(options.sample).toHaveBeenCalledTimes(3)
})

test('teardown before renderer initialization releases the renderer without constructing a preset', async () => {
  const { host, gpu } = setup()
  const create = vi.fn(scene)
  host.select(create)
  host.dispose()
  await Promise.resolve()
  expect(create).not.toHaveBeenCalled()
  expect(gpu.setAnimationLoop).not.toHaveBeenCalled()
  expect(gpu.dispose).toHaveBeenCalledTimes(1)
})
