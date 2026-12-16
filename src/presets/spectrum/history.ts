import { centerHz, columns, frequencies, Metric, type Features } from '../../audio/metrics'
import type { SpectrumSettings } from './settings'

export const segments = 32
export const rows = 64

// An idle faceplate for exploring the instrument before sharing. No audio
// is generated, and the entire pattern is cleared when capture starts.
const face = [
  0, 0, 1, 2, 4, 6, 9, 14, 20, 24, 28, 25,
  20, 23, 18, 12, 10, 14, 19, 17, 23, 20, 16, 12,
  14, 10, 7, 9, 13, 10, 15, 18, 21, 16, 13, 19,
  15, 10, 7, 5, 9, 12, 16, 11, 8, 10, 6, 4,
]

export class History {
  // One byte per tower. Changing the visible count never resizes the texture.
  readonly data = new Uint8Array(columns * rows)
  private readonly kick = new Float32Array(columns)
  private bars = 0
  private minHz = 0
  private maxHz = 0
  private last = -1
  phase = 1

  private idle(bars: number) {
    for (let i = 0; i < bars; i++) {
      const hz = this.minHz * (this.maxHz / this.minHz) ** ((i + 0.5) / bars)
      const fraction = Math.log(hz / frequencies.minHz) / Math.log(frequencies.maxHz / frequencies.minHz)
      // Fade out the final idle slot when the scale extends past the pattern.
      const slot = Math.max(0, fraction) * (face.length - 1)
      const pos = Math.min(slot, face.length - 1)
      const fade = bars === 1 ? 1 : Math.max(0, 1 - (slot - pos))
      const lo = Math.floor(pos)
      const level = bars === 1 ? 20 : face[lo] + (face[Math.ceil(pos)] - face[lo]) * (pos - lo)
      for (let r = 0; r < rows; r++) {
        const x = pos + 4 * Math.sin(r * 0.23)
        const wave = Math.sin(x * 0.43 + r * 0.22) + Math.cos(x * 0.77 - r * 0.27)
        const blend = Math.min(1, r / 10)
        this.data[r * columns + i] = Math.round((level * (1 - blend) + (13 + wave * 6) * blend) * fade)
      }
    }
  }

  update(features: Features, display: SpectrumSettings, live: boolean) {
    const { bars, minHz, maxHz, sensitivity, bassPunch, historySpeed } = display
    const retuned = this.minHz !== minHz || this.maxHz !== maxHz
    const resized = this.bars !== bars || retuned
    if (retuned) {
      this.minHz = minHz
      this.maxHz = maxHz
      for (let i = 0; i < columns; i++) {
        const octaves = Math.abs(Math.log2(centerHz(i, display) / 55))
        this.kick[i] = Math.max(0, 1 - octaves / 1.45)
      }
    }
    this.bars = bars
    if (!live) {
      if (this.last < 0 && !resized) return false
      this.idle(bars)
      this.last = -1
      this.phase = 1
      return true
    }
    const now = features[Metric.time]
    const dt = now - this.last
    if (resized || dt < 0 || dt > 0.25) {
      this.data.fill(0)
      this.phase = 0
    } else {
      // Advance in audio time. At 100% each row represents 50 ms.
      this.phase += dt * 20 * historySpeed / 100
      const elapsed = Math.floor(this.phase)
      if (elapsed) {
        this.data.copyWithin(columns * elapsed, 0)
        for (let i = 1; i < elapsed; i++) this.data.copyWithin(columns * i, 0, columns)
        this.phase -= elapsed
      }
    }
    this.last = now
    const scale = segments * sensitivity / 100
    if (bars === 1) {
      this.data[0] = Math.min(segments, Math.round(features[Metric.volume] * scale))
      return true
    }
    // The worklet can still have a snapshot in flight from the previous range.
    if (features[Metric.minHz] !== minHz || features[Metric.maxHz] !== maxHz) return true
    // Keep narrow tones visible at any bar count. Include the fast kick in
    // the same grouping as the spectrum, so it always lands in the bass.
    const punch = features[Metric.punch] * bassPunch / 100
    let start = 0
    for (let i = 0; i < bars; i++) {
      const end = Math.floor((i + 1) * columns / bars)
      let level = 0
      for (let j = start; j < end; j++) {
        const impact = punch * this.kick[j]
        const strength = features[Metric.spectrum + j] * 0.87
        level = Math.max(level, strength + impact * 0.34, impact * 0.94)
      }
      this.data[i] = Math.min(segments, Math.round(level * scale))
      start = end
    }
    return true
  }
}
