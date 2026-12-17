// Bound both fill cost and vertex cost. Preset data stays on the GPU when
// changing tiers. One second windows keep individual stalls from causing churn.
const tiers = [
  { dpr: 1, pixels: 350_000, instances: 700 },
  { dpr: 1, pixels: 950_000, instances: 1200 },
  { dpr: 1.4, pixels: 1_800_000, instances: 3200 },
  { dpr: 1.8, pixels: 3_200_000, instances: 6400 },
]

export const renderDefaults = { quality: 3, dpr: 180 }
export type RenderSettings = typeof renderDefaults

export class FramePacing {
  mean = 0
  deviation = 0
  private target = 1000 / 60
  private tier: number
  private sum = 0
  private square = 0
  private frames = 0
  private pressure = 0
  private slowFrames = 0
  private stable = 0
  private readonly ceiling: number

  constructor(mobile = false) {
    this.ceiling = mobile ? tiers.length - 2 : tiers.length - 1
    this.tier = this.ceiling
  }

  reset() {
    this.sum = this.square = this.frames = this.pressure = this.stable = this.slowFrames = 0
  }

  get budget() { return tiers[this.tier] }
  capped(quality: number) { return tiers[Math.min(quality, this.tier)] }

  frame(ms: number): boolean {
    if (ms <= 0) return false
    // Several consecutively missed frames can indicate a growing GPU
    // backlog. Step down before it takes seconds to drain.
    this.slowFrames = ms > 1000 / 30 ? this.slowFrames + 1 : 0
    if (this.slowFrames >= 6 && this.tier > 0) {
      this.tier--
      this.reset()
      return true
    }
    this.sum += ms
    this.square += ms * ms
    this.frames++
    if (this.sum < 950) return false
    this.mean = this.sum / this.frames
    this.deviation = Math.sqrt(Math.max(0, this.square / this.frames - this.mean ** 2))
    this.frames = this.sum = this.square = 0
    this.target = Math.max(4, Math.min(this.target, this.mean))
    const busy = this.mean > this.target * 1.21 || this.deviation > this.target * 0.52
    this.pressure = busy ? this.pressure + 1 : 0
    this.stable = !busy && this.mean < this.target * 1.08 ? this.stable + 1 : 0
    // Reserve sub-HD resolution for devices still missing 30 FPS.
    if (this.pressure >= 2 && (this.tier > 1 || (this.tier === 1 && this.mean > 1000 / 30))) this.tier--
    else if (this.stable >= 12 && this.tier < this.ceiling) this.tier++
    else return false
    this.reset()
    return true
  }
}
