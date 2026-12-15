import { columns, Metric } from '../audio/metrics'

export const segments = 32
export const rows = 64
const stride = columns * 4
const step = 0.05

// An idle faceplate for exploring the instrument before sharing. No audio
// is generated, and the entire pattern is cleared when capture starts.
const face = [
  8, 13, 19, 24, 27, 23, 28, 25, 19, 16, 20, 14,
  11, 15, 12, 8, 10, 14, 19, 17, 23, 20, 16, 12,
  14, 10, 7, 9, 13, 10, 15, 18, 21, 16, 13, 19,
  15, 10, 7, 5, 9, 12, 16, 11, 8, 10, 6, 4,
]

export class History {
  // One texel per tower. R is height in LED segments, G is the peak cap.
  readonly data = new Uint8Array(stride * rows)
  private readonly peaks = new Float32Array(columns)
  private readonly until = new Float32Array(columns)
  private next = 0
  private last = 0
  phase = 1

  constructor() {
    this.idle()
  }

  private idle() {
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < columns; i++) {
        const offset = r * stride + 4 * i
        const x = i + 4 * Math.sin(r * 0.23)
        const wave = Math.sin(x * 0.43 + r * 0.22) + Math.cos(x * 0.77 - r * 0.27)
        const blend = Math.min(1, r / 10)
        this.data[offset] = Math.round(face[i] * (1 - blend) + (13 + wave * 6) * blend)
        this.data[offset + 1] = face[i] + 2 + i * 7 % 3
      }
    }
  }

  update(features: Float32Array, sensitivity: number, live: boolean) {
    if (!live) {
      if (this.next === 0) return false
      this.idle()
      this.next = this.last = 0
      this.phase = 1
      return true
    }
    const now = features[Metric.time]
    const dt = now - this.last
    if (this.next === 0 || dt < 0 || dt > 0.25) {
      this.data.fill(0)
      this.peaks.fill(0)
      this.until.fill(0)
      this.next = now + step
    } else if (now >= this.next) {
      // Sample in audio time. Only compact bar heights survive a frame.
      const elapsed = 1 + Math.floor((now - this.next) / step)
      this.data.copyWithin(stride * elapsed, 0)
      for (let i = 1; i < elapsed; i++) this.data.copyWithin(stride * i, 0, stride)
      this.next += step * elapsed
    }
    this.phase = 1 - (this.next - now) / step
    this.last = now
    for (let i = 0; i < columns; i++) {
      // A fast low-frequency onset can lead the long-window reading.
      const impact = features[Metric.punch] * Math.max(0, 1 - Math.abs(i - 5) / 10)
      const strength = features[Metric.spectrum + i] * 0.87
      const level = Math.max(strength + impact * 0.34, impact * 0.94)
      const height = Math.min(segments, Math.round(level * sensitivity * segments))
      if (height >= this.peaks[i]) {
        this.peaks[i] = height
        this.until[i] = now + 0.12
      } else if (now > this.until[i]) {
        this.peaks[i] = Math.max(height, this.peaks[i] - dt * 32)
      }
      this.data[i * 4] = height
      this.data[i * 4 + 1] = Math.round(this.peaks[i])
    }
    return true
  }
}
