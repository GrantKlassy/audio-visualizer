import { Spectrum } from './fft'
import { centerHz, columns, frequencies, type FrequencyRange, Metric as M } from './metrics'

export const fftScale = (rate: number) => rate > 64000 ? 2 : 1
export const shortSize = (rate: number) => 512 * fftScale(rate)
export const longSize = (rate: number) => 2048 * fftScale(rate)
export const subSize = 512
export const subStride = (rate: number) => 12 * fftScale(rate)

export interface Envelope {
  attackMs: number
  releaseMs: number
}

export const envelope: Envelope = { attackMs: 1, releaseMs: 20 }
export type AnalysisSettings = Envelope & FrequencyRange

// Stateful DSP only. No dependency on the worklet global scope or the UI.
export class Analysis {
  readonly values = new Float32Array(M.count)
  readonly rate: number
  private readonly ring: Float32Array
  private readonly short: Spectrum
  private readonly long: Spectrum
  private readonly sub: Spectrum
  private readonly subRing = new Float32Array(subSize)
  private readonly stride: number
  private subIndex = 0
  private subSamples = 0
  private readonly centers = new Float32Array(columns)
  private readonly tilt = new Float32Array(columns)
  private readonly rolloff = new Float32Array(columns)
  private subEnd = 0
  private longEnd = 0
  private readonly reference = new Float32Array(M.count)
  private readonly energy = new Float32Array(M.count)
  private index = 0
  private sinceShort = 0
  private sinceLong = 0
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
  private settings: Envelope

  constructor(rate: number, settings = envelope) {
    this.rate = rate
    this.ring = new Float32Array(longSize(rate))
    this.short = new Spectrum(shortSize(rate), rate)
    this.long = new Spectrum(this.ring.length, rate)
    this.stride = subStride(rate)
    this.sub = new Spectrum(subSize, rate / this.stride)
    this.dcPass = 1 - Math.exp(-2 * Math.PI * 12 / rate)
    this.lowPass = 1 - Math.exp(-2 * Math.PI * 165 / rate)
    this.settings = settings
    this.setRange(frequencies)
  }

  configure(settings: AnalysisSettings) {
    this.settings = settings
    if (settings.minHz !== this.values[M.minHz] || settings.maxHz !== this.values[M.maxHz]) {
      this.setRange(settings)
    }
  }

  private setRange(range: FrequencyRange) {
    this.values[M.minHz] = range.minHz
    this.values[M.maxHz] = range.maxHz
    this.subEnd = this.longEnd = 0
    for (let i = 0; i < columns; i++) {
      const hz = centerHz(i, range)
      this.centers[i] = hz
      if (hz < 120) this.subEnd++
      if (hz < 400) this.longEnd++
      // Compensate for the two 165 Hz low-pass stages in the sub band.
      const compensation = hz < 120 ? 1 + (hz / 165) ** 2 : 1
      this.tilt[i] = 1.35 * compensation * Math.max(1, hz / 160) ** 0.32
      // Roll off infrasonic leakage below the audible bass range.
      this.rolloff[i] = Math.min(1, (hz / 22) ** 4)
    }
    this.values.fill(0, M.spectrum)
    this.energy.fill(0, M.spectrum)
  }

  // The block envelope reacts independently of the FFTs. A holdoff prevents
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

  // Remove DC before windowing so it cannot bleed into the first bass bin.
  // Follow attacks with two low-pass stages without waiting for the long FFT.
  private filter(left: Float32Array, right: Float32Array, peak: number, dt: number) {
    const { ring, dcPass, lowPass, values } = this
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
    const rise = low - Math.max(1.25 * this.lowBaseline, 0.24 * this.inputPeak)
    this.lowBaseline += (this.lowPeak - this.lowBaseline) * (1 - decay)
    const previous = values[M.punch]
    const punch = peak < 0.00008 ? 0 : Math.min(1, rise / (0.45 * this.inputPeak + 0.006))
    const tail = Math.min(this.settings.releaseMs, 70)
    values[M.punch] = Math.max(punch, previous * Math.exp(-1000 * dt / tail))
    return previous < 0.4 && punch >= 0.4
  }

  // Returns true for an urgent onset or a periodic snapshot. No allocation
  // or fixed render-quantum assumption in this path.
  process(left: Float32Array, right: Float32Array, time: number): boolean {
    const { ring, values, rate, energy, reference, centers, subEnd, longEnd } = this
    let peak = 0, squares = 0, sumPower = 0
    const n = left.length
    for (let i = 0; i < n; i++) {
      const l = left[i], r = right[i]
      const mono = (l + r) * 0.5
      peak = Math.max(peak, Math.abs(l), Math.abs(r))
      squares += l * l + r * r
      sumPower += mono * mono
    }
    const dt = n / rate
    const rms = Math.sqrt(squares / (2 * n))
    values[M.rms] = rms
    values[M.peak] = peak
    values[M.time] = time
    values[M.blocks]++
    values[M.frames] = n
    const hit = this.onset(rms, peak, dt, time)
    // Use one channel when the stereo mix would cancel the signal.
    const punch = this.filter(left, sumPower < squares * 0.02 ? left : right, peak, dt)
    this.sinceShort += n
    this.sinceLong += n
    const hop = shortSize(rate) >> 1
    const publish = this.sinceShort >= hop
    if (publish) {
      this.sinceShort %= hop
      this.short.analyze(ring, this.index)
      energy[M.mid] = this.short.band(240, 4000)
      energy[M.treble] = this.short.band(4000, 18000)
      for (let i = longEnd; i < columns; i++) energy[M.spectrum + i] = this.short.level(centers[i])
      if (subEnd) {
        this.sub.analyze(this.subRing, this.subIndex)
        for (let i = 0; i < subEnd; i++) energy[M.spectrum + i] = this.sub.level(centers[i])
      }
      values[M.shortFFTs]++
    }
    if (this.sinceLong >= ring.length / 2) {
      this.sinceLong %= ring.length / 2
      this.long.analyze(ring, this.index)
      energy[M.bass] = this.long.band(20, 240)
      for (let i = subEnd; i < longEnd; i++) energy[M.spectrum + i] = this.long.level(centers[i])
      values[M.longFFTs]++
    }
    energy[M.amplitude] = rms
    const attack = 1 - Math.exp(-1000 * dt / this.settings.attackMs)
    const release = 1 - Math.exp(-1000 * dt / this.settings.releaseMs)
    // Keep absolute stereo RMS for the volume meter, independent of adaptive gain.
    values[M.volume] += (rms - values[M.volume]) * (rms > values[M.volume] ? attack : release)
    const decay = Math.exp(-dt / 1.8)
    for (let i: number = M.amplitude; i <= M.treble; i++) {
      if (i === M.peak || i === M.rms) continue
      reference[i] = Math.max(energy[i], reference[i] * decay)
      const floor = Math.max(0.0015, reference[M.amplitude] * 0.055)
      // Reference each band to the mix as well as its own recent maximum.
      // This keeps bleed from driving a quiet band at full intensity.
      const share = i === M.treble ? 0.22 : i === M.mid ? 0.42 : 0.55
      const target = energy[i] / (Math.max(reference[i], reference[M.amplitude] * share) + floor)
      values[i] += (target - values[i]) * (target > values[i] ? attack : release)
    }
    // Share a reference across columns so weak frequencies stay weak.
    const gain = 1 / Math.max(0.003, reference[M.amplitude])
    for (let i = 0; i < columns; i++) {
      const index = M.spectrum + i
      // The faster bass reading limits the long window's tail after a hit.
      const power = i < subEnd ? Math.min(energy[index], energy[M.bass]) : energy[index]
      // Digital silence can begin releasing before the next FFT hop.
      const level = peak < 0.00008 ? 0 : Math.max(0, power - 0.00008)
      const target = Math.min(1, Math.sqrt(level * gain * this.tilt[i])) * this.rolloff[i]
      values[index] += (target - values[index]) * (target > values[index] ? attack : release)
    }
    return hit || punch || publish
  }
}
