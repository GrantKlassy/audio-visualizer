import { Metric as M, type AudioFrame } from '../../audio/metrics'
import type { Settings } from './settings'

// One event per bass attack. Follow the audio clock even if a frame is
// missed. Preview uses display time and never opens an audio device.
export class Impact {
  private lastClock = -1
  private event = 0
  private previewing = false
  private strength = 0
  private direction = 1
  age = Infinity
  displacement = 0
  shake = 0
  wave = 0

  update(dt: number, audio: AudioFrame, settings: Settings, preview: boolean, reduced: boolean) {
    const { clock, features: f, live } = audio
    const elapsed = clock - this.lastClock
    if (!live || this.lastClock < 0 || elapsed < 0 || elapsed > 0.25) {
      this.event = 0
      if (!this.previewing) this.age = Infinity
    }
    this.lastClock = live ? clock : -1
    const onset = f[M.bassTime]
    const hit = live && onset > 0 && onset !== this.event && clock - onset < 0.09
    if (preview || hit) {
      this.event = onset
      this.strength = preview ? 1 : f[M.bassStrength]
      this.age = 0
      this.previewing = preview
      this.direction *= -1
    } else {
      this.age += this.previewing ? dt : Math.max(0, elapsed)
      if (!this.previewing && onset === this.event) this.strength = Math.max(this.strength, f[M.bassStrength])
    }
    if (this.age > 1) this.previewing = false
    const phase = this.age * 1000 / settings.decay
    const amount = Math.min(1.65, Math.sqrt(this.strength) * settings.punch * settings.sensitivity / 10000)
    // Immediate excursion, a smaller opposite stroke and one damped return.
    this.displacement = phase < 1.6 ? amount * Math.cos(phase * 6.6) * Math.exp(-3.6 * phase) : 0
    this.shake = this.age < 0.22 && !reduced
      ? amount * this.direction * (settings.shake / 100) * Math.exp(-this.age * 20) : 0
    this.wave = this.age < 0.52 ? amount * (1 - this.age / 0.52) * settings.shockwave / 100 : 0
    if (reduced) {
      this.displacement *= 0.12
      this.wave *= 0.18
    }
  }
}
