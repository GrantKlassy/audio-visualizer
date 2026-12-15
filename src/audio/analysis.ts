import { Spectrum } from './fft'
import { Metric as M } from './metrics'

export const fftScale = (rate: number) => rate > 64000 ? 2 : 1
export const shortSize = (rate: number) => 512 * fftScale(rate)
export const longSize = (rate: number) => 2048 * fftScale(rate)

export interface Envelope {
  attackMs: number
  releaseMs: number
}

export const envelope: Envelope = { attackMs: 4, releaseMs: 95 }

// Stateful DSP only. No dependency on the worklet global scope or the UI.
export class Analysis {
  readonly values = new Float32Array(M.count)
  readonly rate: number
  private readonly ring: Float32Array
  private readonly short: Spectrum
  private readonly long: Spectrum
  private readonly reference = new Float32Array(M.count)
  private readonly energy = new Float32Array(M.count)
  private index = 0
  private sinceShort = 0
  private sinceLong = 0
  private baseline = 0
  private lastHit = -1
  private settings: Envelope

  constructor(rate: number, settings = envelope) {
    this.rate = rate
    this.ring = new Float32Array(longSize(rate))
    this.short = new Spectrum(shortSize(rate), rate)
    this.long = new Spectrum(this.ring.length, rate)
    this.settings = settings
  }

  configure(settings: Envelope) {
    this.settings = settings
  }

  // The block envelope reacts independently of both FFTs. A holdoff prevents
  // one attack or successive cycles of a bass note retriggering the impulse.
  private onset(level: number, peak: number, dt: number, time: number) {
    const strength = Math.max(level, peak * 0.48)
    const ratio = strength / (this.baseline + 0.002)
    const hit = ratio > 1.85 && strength > 0.005 && time - this.lastHit > 0.065
    this.baseline += (strength - this.baseline) * (1 - Math.exp(-dt / 0.035))
    if (hit) {
      this.lastHit = time
      this.values[M.onsetTime] = time
      this.values[M.transient] = Math.min(1, (ratio - 1.5) * 0.7)
    } else {
      this.values[M.transient] *= Math.exp(-dt / 0.055)
    }
    return hit
  }

  // Returns true for an urgent onset or a periodic snapshot. No allocation
  // or fixed render-quantum assumption in this path.
  process(left: Float32Array, right: Float32Array, time: number): boolean {
    const { ring, values, rate, energy, reference } = this
    let peak = 0, squares = 0, sumPower = 0
    const n = left.length
    const start = this.index
    for (let i = 0; i < n; i++) {
      const l = left[i], r = right[i]
      const mono = (l + r) * 0.5
      peak = Math.max(peak, Math.abs(l), Math.abs(r))
      squares += l * l + r * r
      sumPower += mono * mono
      ring[this.index] = mono
      this.index = (this.index + 1) & (ring.length - 1)
    }
    // Preserve spectral information for strongly out-of-phase stereo.
    if (sumPower < squares * 0.02) {
      for (let i = 0; i < n; i++) ring[(start + i) & (ring.length - 1)] = left[i]
    }
    const dt = n / rate
    const rms = Math.sqrt(squares / (2 * n))
    values[M.rms] = rms
    values[M.peak] = peak
    values[M.time] = time
    values[M.blocks]++
    values[M.frames] = n
    const hit = this.onset(rms, peak, dt, time)
    this.sinceShort += n
    this.sinceLong += n
    const hop = shortSize(rate) >> 1
    const publish = this.sinceShort >= hop
    if (publish) {
      this.sinceShort %= hop
      this.short.analyze(ring, this.index)
      energy[M.mid] = this.short.band(240, 4000)
      energy[M.treble] = this.short.band(4000, 18000)
      values[M.shortFFTs]++
    }
    if (this.sinceLong >= ring.length / 2) {
      this.sinceLong %= ring.length / 2
      this.long.analyze(ring, this.index)
      energy[M.bass] = this.long.band(25, 240)
      values[M.longFFTs]++
    }
    energy[M.amplitude] = rms
    const attack = 1 - Math.exp(-1000 * dt / this.settings.attackMs)
    const release = 1 - Math.exp(-1000 * dt / this.settings.releaseMs)
    const decay = Math.exp(-dt / 1.8)
    for (let i: number = M.amplitude; i <= M.treble; i++) {
      if (i === M.peak || i === M.rms) continue
      reference[i] = Math.max(energy[i], reference[i] * decay)
      const floor = Math.max(0.0015, reference[M.amplitude] * 0.055)
      const target = energy[i] / (reference[i] + floor)
      values[i] += (target - values[i]) * (target > values[i] ? attack : release)
    }
    return hit || publish
  }
}
