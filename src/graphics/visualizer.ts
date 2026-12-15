import type { WebGPURenderer } from 'three/webgpu'
import type { AudioEngine } from '../audio/engine'
import { Metric } from '../audio/metrics'
import { report } from './diagnostics'
import { FramePacing, type Quality } from './performance'
import type { Preset } from './preset'
import { createRenderer } from './renderer'

export interface Settings {
  quality: Quality
  sensitivity: number
}

export function visualize(
  canvas: HTMLCanvasElement, audio: AudioEngine, settings: Settings, createPreset: () => Preset,
  fail: () => void, stats: HTMLElement | null, flash: HTMLElement | null, fallback: boolean,
) {
  const pacing = new FramePacing()
  const mobile = matchMedia('(pointer: coarse)').matches
  const query = new URLSearchParams(location.search)
  const forceGL = fallback || query.get('backend') === 'webgl'
  let renderer: WebGPURenderer | undefined
  let preset: Preset | undefined
  let disposed = false, failed = false, resize = true
  let last = 0, lastReport = 0, lastOnset = 0, onsetAge = -1
  let quality: Quality | undefined
  let x = 0, y = 0
  let lit = false

  const observer = new ResizeObserver(() => { resize = true })
  observer.observe(canvas)
  const reset = () => {
    last = 0
    pacing.reset()
  }
  const point = (event: PointerEvent) => {
    x = event.clientX / window.innerWidth * 2 - 1
    y = event.clientY / window.innerHeight * 2 - 1
  }
  const center = () => { x = y = 0 }
  canvas.addEventListener('pointermove', point)
  canvas.addEventListener('pointerleave', center)
  document.addEventListener('visibilitychange', reset)

  function fit(gpu: WebGPURenderer, scene: Preset) {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    const { dpr, density, pixels } = pacing.budget
    const scale = Math.min(dpr, window.devicePixelRatio, Math.sqrt(pixels / (w * h)), 4096 / Math.max(w, h))
    gpu.setSize(Math.round(w * scale), Math.round(h * scale), false)
    scene.resize(canvas.width, canvas.height, density)
    resize = false
  }

  function onFailure() {
    if (disposed || failed) return
    failed = true
    void renderer?.setAnimationLoop(null)
    fail()
  }

  function frame(now: number) {
    if (document.hidden || disposed || failed || !renderer || !preset) return
    try {
      const start = import.meta.env.DEV ? performance.now() : 0
      const ms = last ? now - last : 0
      last = now
      if (quality !== settings.quality) {
        quality = settings.quality
        pacing.configure(quality, mobile)
        resize = true
      }
      if (pacing.frame(ms) || resize) fit(renderer, preset)
      const metrics = audio.sample()
      preset.update(Math.min(ms / 1000, 0.08), metrics, settings.sensitivity, x, y)
      renderer.render(preset.scene, preset.camera)
      if (!canvas.dataset.ready) {
        canvas.dataset.ready = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2'
      }
      const pulse = audio.getStatus().kind === 'sync' && metrics[Metric.transient] > 0.35
      if (pulse !== lit && flash) {
        lit = pulse
        flash.hidden = !lit
      }
      if (import.meta.env.DEV && stats && !stats.hidden) {
        const onset = metrics[Metric.onsetTime]
        if (onset !== lastOnset) {
          lastOnset = onset
          onsetAge = onset ? 1000 * (audio.clock - onset) : -1
        }
        if (now - lastReport > 400) {
          stats.textContent = report(renderer, pacing, audio, performance.now() - start, onsetAge)
          lastReport = now
        }
      }
    } catch {
      onFailure()
    }
  }

  void createRenderer(canvas, forceGL).then(gpu => {
    if (disposed) return gpu.dispose()
    renderer = gpu
    renderer.onDeviceLost = onFailure
    renderer.onError = onFailure
    preset = createPreset()
    return renderer.setAnimationLoop(frame)
  }).catch(onFailure)

  return () => {
    disposed = true
    observer.disconnect()
    canvas.removeEventListener('pointermove', point)
    canvas.removeEventListener('pointerleave', center)
    document.removeEventListener('visibilitychange', reset)
    void renderer?.setAnimationLoop(null)
    preset?.dispose()
    void renderer?.dispose()
  }
}
