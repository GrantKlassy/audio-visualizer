import { Metric as M } from './metrics'
import { analysisDefaults } from './settings'

// Follow both the broad low end and the body of a kick. A sustained
// sub note can mask a new attack in the broad envelope alone.
export class BassOnsets {
  threshold = analysisDefaults.kickThreshold / 100
  private readonly gain: number
  private readonly a1: number
  private readonly a2: number
  private z1 = 0
  private z2 = 0
  private body = 0
  private held = 0
  private average = 0
  private last = -1

  constructor(rate: number) {
    // Constant peak gain bandpass, centered at 105 Hz with Q = 1.5.
    const omega = 2 * Math.PI * 105 / rate
    const alpha = Math.sin(omega) / 3
    this.gain = alpha / (1 + alpha)
    this.a1 = -2 * Math.cos(omega) / (1 + alpha)
    this.a2 = (1 - alpha) / (1 + alpha)
  }

  // Run on the existing downsampled, low-passed signal.
  push(sample: number) {
    const x = sample * this.gain
    const y = x + this.z1
    this.z1 = this.z2 - this.a1 * y
    this.z2 = -x - this.a2 * y
    this.body = Math.max(this.body, Math.abs(y))
  }

  detect(low: number, baseline: number, mix: number, dt: number, values: Float32Array) {
    const time = values[M.time]
    // Bound sensitivity to quiet bleed. Compare against recent peaks
    // before updating the baselines so a short rise retains its amplitude.
    const broad = low - Math.max(1.22 * baseline, 0.31 * mix)
    const body = this.body - Math.max(1.26 * this.average, 0.055 * mix)
    const rise = Math.max(broad, body * 1.9)
    const strength = Math.min(1, Math.max(0, rise) / (mix * 0.23 + 0.005))
    const decay = Math.exp(-dt / 0.04)
    this.held = Math.max(this.body, this.held * decay)
    this.average += (this.held - this.average) * (1 - decay)
    this.body = 0
    if (time - this.last < 0.03) {
      values[M.bassStrength] = Math.max(values[M.bassStrength], strength)
    } else if (time - this.last >= 0.095 && strength >= this.threshold && mix > 0.003) {
      this.last = time
      values[M.bassTime] = time
      values[M.bassStrength] = strength
      return true
    }
    return false
  }
}
