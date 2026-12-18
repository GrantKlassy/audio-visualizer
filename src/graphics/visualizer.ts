import type { WebGPURenderer } from 'three/webgpu'
import type { AudioFrame } from '../audio/metrics'
import { diagnostics } from './diagnostics'
import { FramePacing, renderDefaults, type RenderSettings } from './performance'
import type { Preset, PresetFactory } from './preset'
import { bindView, type View } from './view'
import { createRenderer } from './renderer'

interface Options {
  render?: { current: RenderSettings }
  view: View
  sample: () => AudioFrame
  fail: () => void
  stats: HTMLElement | null
  fallback: boolean
}

// One canvas, renderer and display loop for the lifetime of the viewport.
// Only the selected preset owns scene-specific resources and settings.
export function visualize(canvas: HTMLCanvasElement, options: Options) {
  const { view, sample, fail, stats, fallback } = options
  const pacing = new FramePacing(matchMedia('(pointer: coarse)').matches)
  const forceGL = fallback || new URLSearchParams(location.search).get('backend') === 'webgl'
  const report = import.meta.env.DEV && stats ? diagnostics(stats, pacing) : undefined
  let renderer: WebGPURenderer | undefined
  let selected: PresetFactory | undefined, active: PresetFactory | undefined
  let preset: Preset | undefined
  let disposed = false, failed = false, resize = true
  let last = 0, exploring = false
  let pixelSize = 0, zoomSteps = 0, dpr = 0, quality = -1, deviceScale = 0

  const observer = new ResizeObserver(() => { resize = true })
  observer.observe(canvas)
  const reset = () => {
    last = 0
    pacing.reset()
  }
  const unbindView = bindView(canvas, view)
  document.addEventListener('visibilitychange', reset)

  function fit(gpu: WebGPURenderer) {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    const budget = pacing.capped(quality)
    view.aspect = w / h
    const base = Math.min(pixelSize, budget.instances < 1000 ? 288 : 720)
    const shortEdge = Math.min(1080, Math.round(base * 2 ** (zoomSteps / 4)))
    const pixelLimit = shortEdge ? shortEdge / Math.min(w, h) : Infinity
    const scale = Math.min(budget.dpr, deviceScale, dpr / 100, pixelLimit,
      Math.sqrt(budget.pixels / (w * h)), 4096 / Math.max(w, h))
    const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale))
    if (canvas.width !== width || canvas.height !== height) gpu.setSize(width, height, false)
    resize = false
  }

  function onFailure() {
    if (disposed || failed) return
    failed = true
    void renderer?.setAnimationLoop(null)
    fail()
  }

  function frame(now: number) {
    if (document.hidden || disposed || failed || !renderer || !selected) return
    try {
      const start = report ? performance.now() : 0
      const ms = last ? now - last : 0
      last = now
      const pressure = pacing.frame(ms)
      // Coalesce selections during initialization, backgrounding or a single
      // frame. Always fit and draw the incoming scene before it can go idle.
      const switched = active !== selected
      if (switched || !preset) {
        const next = selected()
        preset?.dispose()
        preset = next
        active = selected
      }
      const settings = options.render?.current ?? renderDefaults
      // Increase detail in quarter-octave steps as the subject shrinks.
      // Pinching shouldn't reallocate the drawing buffer on every event.
      const pixels = preset.pixelSize?.() ?? 0
      const steps = pixels && view.zoom < 1 ? Math.round(-4 * Math.log2(view.zoom)) : 0
      const resized = pressure || resize || pixelSize !== pixels || zoomSteps !== steps || dpr !== settings.dpr ||
        quality !== settings.quality || deviceScale !== window.devicePixelRatio
      if (resized) {
        if (pixelSize !== pixels || zoomSteps !== steps) {
          canvas.style.imageRendering = pixels && pixels <= 384 && !steps ? 'pixelated' : ''
        }
        pixelSize = pixels
        zoomSteps = steps
        dpr = settings.dpr
        quality = settings.quality
        deviceScale = window.devicePixelRatio
        fit(renderer)
      }
      if (resized || switched) preset.resize(canvas.width, canvas.height, pacing.capped(quality).instances)
      const dt = Math.min(ms / 1000, 0.08)
      if (preset.automaticCamera) view.advance(dt)
      const moved = view.exploring
      if (exploring !== moved) {
        exploring = moved
        canvas.toggleAttribute('data-exploring', moved)
      }
      const audio = sample()
      const render = preset.update(dt, audio, view)
      if (render || switched || resized) renderer.render(preset.scene, preset.camera)
      if (!canvas.dataset.ready) {
        canvas.dataset.ready = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2'
      }
      report?.(renderer, audio, now, start, preset)
    } catch {
      onFailure()
    }
  }

  void createRenderer(canvas, forceGL).then(gpu => {
    if (disposed) return gpu.dispose()
    renderer = gpu
    renderer.onDeviceLost = onFailure
    renderer.onError = onFailure
    return renderer.setAnimationLoop(frame)
  }).catch(onFailure)

  return {
    select(factory: PresetFactory) {
      selected = factory
    },
    dispose() {
      if (disposed) return
      disposed = true
      observer.disconnect()
      unbindView()
      document.removeEventListener('visibilitychange', reset)
      void renderer?.setAnimationLoop(null)
      preset?.dispose()
      void renderer?.dispose()
    },
  }
}
