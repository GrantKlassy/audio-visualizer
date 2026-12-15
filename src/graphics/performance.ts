export type Quality = 'Auto' | 'Eco' | 'High' | 'Ultra'

// Bound both fill cost and vertex cost. Preset data stays on the GPU when
// changing tiers. One second windows keep individual stalls from causing churn.
const tiers = [
  { dpr: 1, pixels: 950_000, density: 0.42 },
  { dpr: 1.4, pixels: 1_800_000, density: 0.68 },
  { dpr: 1.8, pixels: 3_200_000, density: 1 },
  { dpr: 2.5, pixels: 6_000_000, density: 1 },
]

export class FramePacing {
  mean = 0
  deviation = 0
  private target = 1000 / 60
  private tier = 2
  private quality: Quality = 'Auto'
  private sum = 0
  private square = 0
  private frames = 0
  private pressure = 0
  private stable = 0
  private ceiling = 2

  configure(quality: Quality, mobile: boolean) {
    this.quality = quality
    this.ceiling = mobile ? 1 : 2
    this.tier = quality === 'Auto' ? this.ceiling : quality === 'Eco' ? 0 : quality === 'High' ? 2 : 3
    this.reset()
  }

  reset() {
    this.sum = this.square = this.frames = this.pressure = this.stable = 0
  }

  get budget() { return tiers[this.tier] }

  frame(ms: number): boolean {
    if (ms <= 0) return false
    this.sum += ms
    this.square += ms * ms
    this.frames++
    if (this.sum < 950) return false
    this.mean = this.sum / this.frames
    this.deviation = Math.sqrt(Math.max(0, this.square / this.frames - this.mean ** 2))
    this.frames = this.sum = this.square = 0
    if (this.quality !== 'Auto') return false
    this.target = Math.max(4, Math.min(this.target, this.mean))
    const busy = this.mean > this.target * 1.21 || this.deviation > this.target * 0.52
    this.pressure = busy ? this.pressure + 1 : 0
    this.stable = !busy && this.mean < this.target * 1.08 ? this.stable + 1 : 0
    if (this.pressure >= 2 && this.tier > 0) this.tier--
    else if (this.stable >= 12 && this.tier < this.ceiling) this.tier++
    else return false
    this.reset()
    return true
  }
}
