import { canCapture, capture, captureError, preferredInput } from './capture'
import { AnalysisGraph } from './graph'
import { Metric as M, type AudioFrame } from './metrics'
import { analysisDefaults, type AnalysisSettings } from './settings'
import { Timeline } from './timeline'

interface Status {
  sharing: boolean
  pending: boolean
  error?: string
}

const initial: Status = { sharing: false, pending: false }

export class AudioEngine {
  readonly input = preferredInput()
  private readonly timeline = new Timeline()
  private readonly frame = { features: this.timeline.sample(0), live: false, clock: 0, rate: 0 }
  private graph?: AnalysisGraph
  private track?: MediaStreamTrack
  private status = initial
  private listeners = new Set<() => void>()
  private settings = analysisDefaults
  private visible = true

  getStatus = () => this.status
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private notify(status: Status) {
    this.status = status
    this.listeners.forEach(listener => listener())
  }

  get rate() { return this.graph?.context.sampleRate ?? 0 }

  sample = (): AudioFrame => {
    const { frame } = this
    frame.live = this.status.sharing
    frame.rate = this.rate
    frame.clock = this.graph?.context.currentTime ?? 0
    const f = frame.features = this.timeline.sample(frame.clock)
    // Scale the borrowed display sample only. Leave clocks, detector
    // thresholds, waveform shape and absolute meters untouched.
    const gain = this.settings.master / 100
    if (gain !== 1) {
      f[M.amplitude] *= gain
      for (let i: number = M.bass; i <= M.flux; i++) f[i] *= gain
      f[M.punch] *= gain
      f[M.bassStrength] *= gain
      for (let i: number = M.spectrum; i < M.count; i++) f[i] *= gain
    }
    return frame
  }

  configure(settings: AnalysisSettings) {
    this.settings = settings
    this.graph?.configure(settings)
  }

  start = async () => {
    if (this.status.pending || this.status.sharing) return
    if (!canCapture(this.input)) return this.fail(new Error('Audio capture requires HTTPS and a supported browser.'))
    this.notify({ ...initial, pending: true })
    let graph: AnalysisGraph | undefined
    try {
      // A new graph identifies each request, even if an earlier picker is still open.
      graph = this.graph = new AnalysisGraph(this.timeline)
      const ready = graph.prepare()
      const source = capture(this.input).then(track => {
        if (graph !== this.graph) return track.stop()
        this.track = track
        track.onended = this.stop
      })
      await Promise.all([ready, source])
      if (graph !== this.graph) return
      if (this.track?.readyState !== 'live') return this.stop()
      graph.attach(this.track)
      if (this.visible) graph.connect(this.settings, this.fail)
      this.notify({ sharing: true, pending: false })
    } catch (error) {
      if (graph === this.graph) this.fail(error)
    }
  }

  setVisible(visible: boolean) {
    this.visible = visible
    if (!visible) this.graph?.disconnect()
    else if (this.status.sharing) {
      try {
        this.graph?.connect(this.settings, this.fail)
      } catch (error) {
        this.fail(error)
      }
    }
  }

  private release() {
    this.graph?.dispose()
    this.graph = undefined
    if (this.track) {
      this.track.onended = null
      this.track.stop()
      this.track = undefined
    }
  }

  private fail = (error: unknown) => {
    this.release()
    this.notify({ ...initial, error: captureError(this.input, error) })
  }

  stop = () => {
    this.release()
    this.notify(initial)
  }

  dispose() {
    this.stop()
    this.listeners.clear()
  }
}
