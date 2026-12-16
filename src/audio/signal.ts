import { BassOnsets } from './bass'
import { Metric as M, waveBins } from './metrics'
import { longSize, shortSize, subSize, subStride } from './settings'

// Block-level measurements and time-domain attacks run even between FFTs.
// Keep the filtered samples in two circular windows for the spectral stage.
export class Signal {
  readonly rate: number
  readonly ring: Float32Array
  readonly subRing = new Float32Array(subSize)
  index = 0
  rms = 0
  subIndex = 0
  readonly bass: BassOnsets
  private readonly stride: number
  private readonly bucketSize: number
  private subSamples = 0
  private baseline = 0
  private lastHit = -1
  private readonly dcPass: number
  private readonly lowPass: number
  private dc = 0
  private low1 = 0
  private low2 = 0
  private lowPeak = 0
  private lowBaseline = 0
  private inputPeak = 0

  constructor(rate: number) {
    this.rate = rate
    this.ring = new Float32Array(longSize(rate))
    this.stride = subStride(rate)
    this.bass = new BassOnsets(rate / this.stride)
    this.bucketSize = shortSize(rate) / waveBins
    this.dcPass = 1 - Math.exp(-2 * Math.PI * 12 / rate)
    this.lowPass = 1 - Math.exp(-2 * Math.PI * 165 / rate)
  }

  // Trace the waveform with signed areas, oldest first. Only the relative
  // contour (31 levels) leaves the worklet, never individual PCM samples.
  contour(values: Float32Array) {
    const { ring, bucketSize } = this
    let cursor = this.index - bucketSize * waveBins
    let peak = 0.006 * bucketSize
    for (let i = 0; i < waveBins; i++) {
      let area = 0
      for (let j = 0; j < bucketSize; j++) area += ring[cursor++ & (ring.length - 1)]
      peak = Math.max(peak, Math.abs(area))
      values[M.wave + i] = area
    }
    for (let i = 0; i < waveBins; i++) {
      values[M.wave + i] = Math.round(values[M.wave + i] * 15 / peak) / 15
    }
  }

  // The block envelope reacts independently of the FFTs. A holdoff prevents
  // one attack or successive cycles of a bass note retriggering the impulse.
  private onset(level: number, peak: number, dt: number, time: number, values: Float32Array) {
    const strength = Math.max(level, peak * 0.48)
    const ratio = strength / (this.baseline + 0.002)
    const hit = ratio > 1.85 && strength > 0.005 && time - this.lastHit > 0.065
    this.baseline += (strength - this.baseline) * (1 - Math.exp(-dt / 0.035))
    if (hit) {
      this.lastHit = time
      values[M.onsetTime] = time
      values[M.transient] = Math.min(1, (ratio - 1.5) * 0.7)
    } else {
      values[M.transient] *= Math.exp(-dt / 0.055)
    }
    return hit
  }

  // Remove DC before windowing so it cannot bleed into the first bass bin.
  // Follow attacks with two low-pass stages without waiting for the long FFT.
  private filter(left: Float32Array, right: Float32Array, peak: number, dt: number, releaseMs: number, values: Float32Array) {
    const { ring, dcPass, lowPass } = this
    let dc = this.dc, a = this.low1, b = this.low2, low = 0
    for (let i = 0; i < left.length; i++) {
      const mono = (left[i] + right[i]) * 0.5
      dc += dcPass * (mono - dc)
      const sample = mono - dc
      ring[this.index] = sample
      this.index = (this.index + 1) & (ring.length - 1)
      a += lowPass * (sample - a)
      b += lowPass * (a - b)
      // Reuse the filtered signal for a longer, low-rate bass window.
      if (++this.subSamples === this.stride) {
        this.subSamples = 0
        this.bass.push(b)
        this.subRing[this.subIndex] = b
        this.subIndex = (this.subIndex + 1) & (subSize - 1)
      }
      low = Math.max(low, Math.abs(b))
    }
    this.dc = dc
    this.low1 = a
    this.low2 = b

    // Bridge individual sub-bass cycles, then compare the rise to the
    // recent bass level and the whole mix. A held note fires only once.
    const decay = Math.exp(-dt / 0.045)
    this.inputPeak = Math.max(peak, this.inputPeak * decay)
    this.lowPeak = Math.max(low, this.lowPeak * decay)
    const onset = this.bass.detect(low, this.lowBaseline, this.inputPeak, dt, values)
    const rise = low - Math.max(1.25 * this.lowBaseline, 0.24 * this.inputPeak)
    this.lowBaseline += (this.lowPeak - this.lowBaseline) * (1 - decay)
    const previous = values[M.punch]
    const punch = peak < 0.00008 ? 0 : Math.min(1, rise / (0.45 * this.inputPeak + 0.006))
    const tail = Math.min(releaseMs, 70)
    values[M.punch] = Math.max(punch, previous * Math.exp(-1000 * dt / tail))
    return onset || (previous < 0.4 && punch >= 0.4)
  }

  process(left: Float32Array, right: Float32Array, time: number, dt: number, releaseMs: number, values: Float32Array) {
    let peak = 0, squares = 0, sumPower = 0
    const n = left.length
    for (let i = 0; i < n; i++) {
      const l = left[i], r = right[i]
      const mono = (l + r) * 0.5
      peak = Math.max(peak, Math.abs(l), Math.abs(r))
      squares += l * l + r * r
      sumPower += mono * mono
    }
    const rms = this.rms = Math.sqrt(squares / (2 * n))
    values[M.rms] = rms
    values[M.peak] = peak
    values[M.time] = time
    values[M.blocks]++
    values[M.frames] = n
    const hit = this.onset(rms, peak, dt, time, values)
    // Use one channel when the stereo mix would cancel the signal.
    const punch = this.filter(left, sumPower < squares * 0.02 ? left : right, peak, dt, releaseMs, values)
    return hit || punch
  }
}
