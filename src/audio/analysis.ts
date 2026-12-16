import { Metric as M } from './metrics'
import { envelope, type AnalysisSettings, type Envelope } from './settings'
import { Signal } from './signal'
import { SpectralAnalysis } from './spectral'
import { Levels } from './levels'

// One instance per worklet. All stages operate on preallocated buffers.
export class Analysis {
  readonly values = new Float32Array(M.count)
  private readonly signal: Signal
  private readonly spectrum: SpectralAnalysis
  private readonly levels = new Levels()
  private settings: Envelope

  constructor(rate: number, settings = envelope) {
    this.signal = new Signal(rate)
    this.spectrum = new SpectralAnalysis(rate, this.values)
    this.settings = settings
  }

  configure(settings: AnalysisSettings) {
    this.settings = settings
    this.signal.bass.threshold = settings.kickThreshold / 100
    this.spectrum.setRange(settings, this.values)
  }

  process(left: Float32Array, right: Float32Array, time: number): boolean {
    const { signal, spectrum, settings, values } = this
    const dt = left.length / signal.rate
    const urgent = signal.process(left, right, time, dt, settings.releaseMs, values)
    const publish = spectrum.process(signal, left.length, values)
    this.levels.update(values, spectrum, settings, dt, signal.rms)
    if (urgent || publish) signal.contour(values)
    return urgent || publish
  }
}
