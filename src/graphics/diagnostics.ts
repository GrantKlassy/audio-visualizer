import type { WebGPURenderer } from 'three/webgpu'
import { longSize, shortSize, subSize, subStride } from '../audio/settings'
import { type AudioFrame, Metric as M } from '../audio/metrics'
import type { FramePacing } from './performance'

function report(
  renderer: WebGPURenderer, pacing: FramePacing, audio: AudioFrame, cpu: number, onsetAge: number,
) {
  const rate = audio.rate
  const v = audio.features
  const canvas = renderer.domElement
  const fps = pacing.mean > 0 ? Math.round(1000 / pacing.mean) : '…'
  return [
    `${canvas.dataset.ready}   ${canvas.width} × ${canvas.height}   ${renderer.info.render.drawCalls} draws`,
    `${fps} FPS   ${pacing.mean.toFixed(2)} ms   σ ${pacing.deviation.toFixed(2)} ms`,
    `CPU submit ${cpu.toFixed(2)} ms`,
    rate ? `${rate} Hz   FFT ${shortSize(rate)} / ${longSize(rate)}   Sub ${subSize} at 1/${subStride(rate)} rate` : 'Audio idle',
    `${v[M.blocks]} blocks × ${v[M.frames]} samples   FFTs ${v[M.shortFFTs]} / ${v[M.longFFTs]}`,
    `Peak ${v[M.peak].toFixed(3)}   RMS ${v[M.rms].toFixed(3)}   Attack ${v[M.transient].toFixed(2)}   Punch ${v[M.punch].toFixed(2)}`,
    `Bass ${v[M.bass].toFixed(2)}   Mid ${v[M.mid].toFixed(2)}   High ${v[M.treble].toFixed(2)}`,
    `Onset block → frame sample (audio clock) ${onsetAge < 0 ? '–' : onsetAge.toFixed(1) + ' ms'}`,
  ].join('\n')
}

export function diagnostics(stats: HTMLElement, pacing: FramePacing) {
  let lastReport = 0, lastOnset = 0, onsetAge = -1
  return (renderer: WebGPURenderer, audio: AudioFrame, now: number, start: number) => {
    if (stats.hidden) return
    const onset = audio.features[M.onsetTime]
    if (onset !== lastOnset) {
      lastOnset = onset
      onsetAge = onset ? 1000 * (audio.clock - onset) : -1
    }
    if (now - lastReport > 400) {
      stats.textContent = report(renderer, pacing, audio, performance.now() - start, onsetAge)
      lastReport = now
    }
  }
}
