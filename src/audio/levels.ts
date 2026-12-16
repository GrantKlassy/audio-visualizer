import { columns, Metric as M } from './metrics'
import type { Envelope } from './settings'
import type { SpectralAnalysis } from './spectral'

// Adaptive normalization and attack/release envelopes run every block.
export class Levels {
  private readonly reference = new Float32Array(M.count)

  update(values: Float32Array, spectrum: SpectralAnalysis, settings: Envelope, dt: number, rms: number) {
    const { energy, subEnd, tilt, rolloff } = spectrum
    const { reference } = this
    const peak = values[M.peak]
    energy[M.amplitude] = rms
    const attack = 1 - Math.exp(-1000 * dt / settings.attackMs)
    const release = 1 - Math.exp(-1000 * dt / settings.releaseMs)
    // Keep absolute stereo RMS for displays, independent of adaptive gain.
    values[M.volume] += (rms - values[M.volume]) * (rms > values[M.volume] ? attack : release)
    const decay = Math.exp(-dt / 1.8)
    for (let i: number = M.amplitude; i <= M.presence; i++) {
      if (i === M.peak || i === M.rms || i === M.transient) continue
      reference[i] = Math.max(energy[i], reference[i] * decay)
      const floor = Math.max(0.0015, reference[M.amplitude] * 0.055)
      // Reference each band to the mix as well as its own recent maximum.
      // This keeps bleed from driving a quiet band at full intensity.
      const share = i === M.treble || i === M.presence ? 0.22 : i === M.mid || i === M.body ? 0.42 : 0.55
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
      const target = Math.min(1, Math.sqrt(level * gain * tilt[i])) * rolloff[i]
      values[index] += (target - values[index]) * (target > values[index] ? attack : release)
    }
  }
}
