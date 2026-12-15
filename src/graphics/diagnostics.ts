import type { WebGPURenderer } from 'three/webgpu'
import { longSize, shortSize, subSize, subStride } from '../audio/analysis'
import type { AudioEngine } from '../audio/engine'
import { Metric as M } from '../audio/metrics'
import type { FramePacing } from './performance'

export function report(
  renderer: WebGPURenderer, pacing: FramePacing, audio: AudioEngine, cpu: number, onsetAge: number,
) {
  const rate = audio.rate
  const v = audio.timeline.latest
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
    `Onset block → submit (audio clock) ${onsetAge < 0 ? '–' : onsetAge.toFixed(1) + ' ms'}`,
  ].join('\n')
}
