import { Metric } from './metrics'

// Keep a bounded history in audio time. A slow frame can skip snapshots, but
// still sees the strongest impulse since its previous sample.
export class Timeline {
  private readonly history = new Float32Array(128 * Metric.count)
  private readonly result = new Float32Array(Metric.count)
  private cursor = 0
  private length = 0
  private lastTime = 0

  reset() {
    this.length = this.cursor = this.lastTime = 0
    this.result.fill(0)
  }

  push(frame: Float32Array) {
    this.history.set(frame, this.cursor)
    this.cursor = (this.cursor + Metric.count) % this.history.length
    this.length = Math.min(this.length + 1, 128)
  }

  sample(target: number): Float32Array {
    const { history, result } = this
    let index = this.cursor
    let found = false, strongest = 0, punch = 0, flux = 0
    for (let n = 0; n < this.length; n++) {
      index = (index + history.length - Metric.count) % history.length
      const time = history[index + Metric.time]
      if (time > target) continue
      if (!found) {
        for (let i = 0; i < Metric.count; i++) result[i] = history[index + i]
        found = true
      }
      if (time <= this.lastTime || target - time > 0.055) break
      strongest = Math.max(strongest, history[index + Metric.transient])
      punch = Math.max(punch, history[index + Metric.punch])
      flux = Math.max(flux, history[index + Metric.flux])
    }
    if (!found || target - result[Metric.time] > 0.25) result.fill(0)
    else {
      result[Metric.transient] = Math.max(strongest, result[Metric.transient])
      result[Metric.punch] = Math.max(punch, result[Metric.punch])
      result[Metric.flux] = Math.max(flux, result[Metric.flux])
    }
    this.lastTime = target
    return result
  }
}
