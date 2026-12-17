import { Metric as M, type AudioFrame } from '../../audio/metrics'
import type { RetroSettings } from './settings'

const bands = [M.sub, M.upperBass, M.lowMid, M.body, M.presence, M.treble]
const attack = [0.032, 0.01, 0.025, 0.022, 0.012, 0.005]
const release = [0.32, 0.16, 0.21, 0.15, 0.11, 0.075]
const unit = (x: number) => Math.min(1, Math.max(0, x))

// Worklet events bypass both spectral windows and the sustained envelopes.
// The initial excursion is visible even if there was no simulation tick.
export class Motion {
  private last = -1
  private onset = 0
  private strength = 0
  private previewing = false
  readonly bands = new Float32Array(6)
  age = Infinity
  strike = 0
  kick = 0
  recoil = 0
  level = 0
  sustained = 0
  snap = 0
  flux = 0
  time = 0
  step = 0
  flow = 0
  elapsed = 0
  reset = false

  update(dt: number, audio: AudioFrame, settings: RetroSettings, preview: boolean, reduced: boolean) {
    const { live, features: f, clock } = audio
    const delta = clock - this.last
    this.reset = live ? this.last < 0 || delta < 0 || delta > 0.25 : this.last >= 0
    this.last = live ? clock : -1
    if (this.reset) {
      this.bands.fill(0)
      this.age = Infinity
      this.level = this.sustained = this.snap = this.flux = this.onset = 0
    }
    const elapsed = this.elapsed = live && !this.reset ? Math.min(delta, 0.08) : dt
    const energy = live ? unit(f[M.amplitude] * (0.48 + 0.52 * unit(Math.sqrt(f[M.volume] * 5)))) : 0
    this.level = Math.max(energy, this.level * Math.exp(-elapsed / 0.115))
    this.sustained += (this.level - this.sustained) * (1 - Math.exp(-elapsed / 3.4))
    const snap = live ? f[M.transient] * settings.transients / 100 : 0
    this.snap = Math.max(Math.min(snap, 1.6), this.snap * Math.exp(-elapsed / 0.085))
    this.flux = Math.max(live ? unit(f[M.flux]) : 0, this.flux * Math.exp(-elapsed / 0.13))
    for (let i = 0; i < bands.length; i++) {
      const diff = (live ? unit(f[bands[i]]) : 0) - this.bands[i]
      this.bands[i] += diff * (1 - Math.exp(-elapsed / (diff > 0 ? attack[i] : release[i])))
    }

    const stamp = f[M.bassTime]
    const fresh = live && stamp > 0 && stamp !== this.onset && clock - stamp < 0.09
    if (fresh || preview) {
      this.onset = stamp
      this.previewing = preview
      this.strength = preview ? 1 : f[M.bassStrength]
      this.age = 0
    } else {
      this.age += this.previewing ? dt : elapsed
      if (!this.previewing && stamp === this.onset) this.strength = Math.max(this.strength, f[M.bassStrength])
    }
    const amplitude = Math.min(1.65, Math.sqrt(this.strength) * settings.punch / 100) * (reduced ? 0.13 : 1)
    this.strike = preview || fresh ? amplitude : 0
    const phase = this.age * 1000 / settings.decay
    this.kick = phase < 4 ? amplitude * Math.exp(-phase * 1.9) : 0
    this.recoil = this.kick ? this.kick * Math.cos(phase * 5.5) : 0
    const pace = live ? 0.06 + 0.82 * this.level + 0.83 * this.sustained + this.flux * 0.46 : 0.74
    this.flow = reduced ? 0 : dt * pace
    this.step = this.flow * settings.speed / 100
    this.time += this.step
  }
}
