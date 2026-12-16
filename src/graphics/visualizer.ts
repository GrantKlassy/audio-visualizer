import type { WebGPURenderer } from 'three/webgpu'
import type { AudioFrame, Features } from '../audio/metrics'
import { diagnostics } from './diagnostics'
import { FramePacing } from './performance'
import type { Preset, PresetFactory } from './preset'
import { bindView, type View } from './view'
import { createRenderer } from './renderer'

interface Options {
  view: View
  sample: () => AudioFrame
  showLevels: (features: Features) => void
  fail: () => void
  stats: HTMLElement | null
  fallback: boolean
}

// One canvas, renderer and display loop for the lifetime of the viewport.
// Only the selected preset owns scene-specific resources and settings.
export function visualize(canvas: HTMLCanvasElement, options: Options) {
  const { view, sample, showLevels, fail, stats, fallback } = options
  const pacing = new FramePacing(matchMedia('(pointer: coarse)').matches)
  const forceGL = fallback || new URLSearchParams(location.search).get('backend') === 'webgl'
  const report = import.meta.env.DEV && stats ? diagnostics(stats, pacing) : undefined
  let renderer: WebGPURenderer | undefined
  let selected: PresetFactory | undefined, active: PresetFactory | undefined
  let preset: Preset | undefined
  let disposed = false, failed = false, resize = true
  let last = 0, exploring = false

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
    const { dpr, pixels } = pacing.budget
    const scale = Math.min(dpr, window.devicePixelRatio, Math.sqrt(pixels / (w * h)), 4096 / Math.max(w, h))
    gpu.setSize(Math.round(w * scale), Math.round(h * scale), false)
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
      const resized = pacing.frame(ms) || resize
      if (resized) fit(renderer)
      // Coalesce selections during initialization, backgrounding or a single
      // frame. Always fit and draw the incoming scene before it can go idle.
      const switched = active !== selected
      if (switched || !preset) {
        const next = selected()
        preset?.dispose()
        preset = next
        active = selected
      }
      if (resized || switched) preset.resize(canvas.width, canvas.height, pacing.budget.instances)
      const moved = view.exploring
      if (exploring !== moved) {
        exploring = moved
        canvas.toggleAttribute('data-exploring', moved)
      }
      const audio = sample()
      const render = preset.update(Math.min(ms / 1000, 0.08), audio, view)
      if (render || switched || resized) renderer.render(preset.scene, preset.camera)
      if (!canvas.dataset.ready) {
        canvas.dataset.ready = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2'
      }
      showLevels(audio.features)
      report?.(renderer, audio, now, start)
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
