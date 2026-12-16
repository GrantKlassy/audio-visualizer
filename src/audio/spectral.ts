import { Spectrum } from './fft'
import { centerHz, columns, frequencies, type FrequencyRange, Metric as M } from './metrics'
import { longSize, shortSize, subSize, subStride } from './settings'
import type { Signal } from './signal'

// Each transform publishes into the same energy buffer at its own hop.
export class SpectralAnalysis {
  readonly energy = new Float32Array(M.count)
  readonly tilt = new Float32Array(columns)
  readonly rolloff = new Float32Array(columns)
  subEnd = 0
  private readonly centers = new Float32Array(columns)
  private readonly short: Spectrum
  private readonly previous: Float32Array
  private readonly long: Spectrum
  private readonly sub: Spectrum
  private readonly hop: number
  private longEnd = 0
  private sinceShort = 0
  private sinceLong = 0

  constructor(rate: number, values: Float32Array) {
    this.short = new Spectrum(shortSize(rate), rate)
    this.previous = new Float32Array(shortSize(rate) / 2)
    this.long = new Spectrum(longSize(rate), rate)
    this.sub = new Spectrum(subSize, rate / subStride(rate))
    this.hop = shortSize(rate) >> 1
    this.setRange(frequencies, values)
  }

  setRange(range: FrequencyRange, values: Float32Array) {
    if (range.minHz === values[M.minHz] && range.maxHz === values[M.maxHz]) return
    values[M.minHz] = range.minHz
    values[M.maxHz] = range.maxHz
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
    values.fill(0, M.spectrum)
    this.energy.fill(0, M.spectrum)
  }

  process(signal: Signal, n: number, values: Float32Array) {
    const { ring, index, subRing, subIndex } = signal
    const { energy, centers, subEnd, longEnd, hop } = this
    this.sinceShort += n
    this.sinceLong += n
    const publish = this.sinceShort >= hop
    if (publish) {
      this.sinceShort %= hop
      this.short.analyze(ring, index)
      values[M.flux] = this.short.flux(this.previous)
      energy[M.mid] = this.short.band(240, 4000)
      energy[M.body] = this.short.band(500, 2000)
      energy[M.presence] = this.short.band(2000, 4000)
      energy[M.treble] = this.short.band(4000, 18000)
      for (let i = longEnd; i < columns; i++) energy[M.spectrum + i] = this.short.level(centers[i])
      this.sub.analyze(subRing, subIndex)
      energy[M.sub] = this.sub.band(20, 60)
      for (let i = 0; i < subEnd; i++) energy[M.spectrum + i] = this.sub.level(centers[i])
      values[M.shortFFTs]++
    }
    if (this.sinceLong >= ring.length / 2) {
      this.sinceLong %= ring.length / 2
      this.long.analyze(ring, index)
      energy[M.bass] = this.long.band(20, 240)
      energy[M.upperBass] = this.long.band(60, 240)
      energy[M.lowMid] = this.long.band(240, 500)
      for (let i = subEnd; i < longEnd; i++) energy[M.spectrum + i] = this.long.level(centers[i])
      values[M.longFFTs]++
    }
    return publish
  }
}
