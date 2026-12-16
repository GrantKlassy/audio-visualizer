import { Metric as M, waveBins, type AudioFrame } from '../../audio/metrics'

export const rows = 96
export const width = waveBins + 2
const stride = width * 4
const bands = [M.sub, M.upperBass, M.lowMid, M.body, M.presence, M.treble]
const attacks = [0.044, 0.012, 0.036, 0.024, 0.014, 0.006]
const releases = [0.29, 0.15, 0.21, 0.18, 0.12, 0.085]
const clamp = (value: number) => Math.max(0, Math.min(1, value))

// The first two texels of each row are six envelopes, impact and flux.
// The rest trace the waveform. Row zero is live between 50 ms snapshots.
export class Wake {
  readonly data = new Uint8Array(stride * rows)
  private readonly levels = new Float32Array(6)
  private last = -1
  phase = 0
  energy = 0
  sustained = 0
  impact = 0
  kick = 0
  flux = 0

  constructor() {
    this.clear()
  }

  private clear() {
    this.data.fill(0)
    for (let r = 0; r < this.data.length; r += stride) {
      for (let i = 0; i < waveBins; i++) this.data[r + 8 + i * 4] = 127
    }
  }

  update(audio: AudioFrame, gain: number) {
    const { features: f, clock } = audio
    if (!audio.live && this.last < 0) return false
    const dt = clock - this.last
    if (!audio.live || this.last < 0 || dt < 0 || dt > 0.25) {
      this.clear()
      this.levels.fill(0)
      this.phase = this.sustained = this.energy = this.impact = this.kick = this.flux = 0
      this.last = audio.live ? clock : -1
      if (!audio.live) return true
    }
    const elapsed = clock - this.last
    this.last = clock
    this.phase += elapsed * 20
    const whole = Math.floor(this.phase)
    if (whole) {
      this.data.copyWithin(whole * stride, 0)
      for (let i = 1; i < whole; i++) this.data.copyWithin(i * stride, 0, stride)
      this.phase -= whole
    }
    // Adaptive gain keeps a quiet signal readable. Retain some absolute
    // RMS so a gradual crescendo still grows after normalization settles.
    const energy = clamp(f[M.amplitude] * (0.55 + 0.45 * clamp(Math.sqrt(f[M.volume] * 5))) * gain)
    this.energy = Math.max(energy, this.energy * Math.exp(-elapsed / 0.12))
    this.sustained += (this.energy - this.sustained) * (1 - Math.exp(-elapsed / 4))
    this.kick = Math.max(clamp(f[M.punch] * gain), this.kick * Math.exp(-elapsed / 0.14))
    this.impact = Math.max(clamp(f[M.transient] * gain), this.impact * Math.exp(-elapsed / 0.095))
    this.flux = Math.max(clamp(f[M.flux] * gain), this.flux * Math.exp(-elapsed / 0.08))
    for (let i = 0; i < bands.length; i++) {
      const delta = clamp(f[bands[i]] * gain) - this.levels[i]
      this.levels[i] += delta * (1 - Math.exp(-elapsed / (delta > 0 ? attacks[i] : releases[i])))
      this.data[i] = Math.round(255 * this.levels[i])
    }
    this.data[6] = Math.round(255 * Math.max(this.impact, this.kick))
    this.data[7] = Math.round(255 * this.flux)
    for (let i = 0; i < waveBins; i++) {
      this.data[8 + i * 4] = Math.round(127 * (1 + f[M.wave + i] * energy))
    }
    return true
  }
}
