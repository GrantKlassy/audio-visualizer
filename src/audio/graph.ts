import workletUrl from './analysis.worklet.ts?worker&url'
import type { AnalysisSettings } from './settings'
import type { Timeline } from './timeline'

// Owns Web Audio resources for one session. The input track belongs to the
// caller, so the worklet can be suspended without giving up permission.
export class AnalysisGraph {
  readonly context = new AudioContext({ latencyHint: 'interactive' })
  private input?: MediaStreamAudioSourceNode
  private analyzer?: AudioWorkletNode
  private readonly timeline: Timeline

  constructor(timeline: Timeline) {
    this.timeline = timeline
  }

  prepare() {
    // Resume within the gesture, before the permission picker opens.
    return Promise.all([this.context.resume(), this.context.audioWorklet.addModule(workletUrl)])
  }

  attach(track: MediaStreamTrack) {
    this.input = this.context.createMediaStreamSource(new MediaStream([track]))
  }

  configure(settings: AnalysisSettings) {
    this.analyzer?.port.postMessage(settings)
  }

  connect(settings: AnalysisSettings, onFailure: (error: unknown) => void) {
    if (!this.input || this.analyzer) return
    // A sink with no outputs cannot route the capture back to the speakers.
    const node = this.analyzer = new AudioWorkletNode(this.context, 'audio-analysis', {
      channelCount: 2, channelCountMode: 'clamped-max', numberOfOutputs: 0,
    })
    this.configure(settings)
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (this.analyzer === node) this.timeline.push(data)
    }
    node.onprocessorerror = () => {
      if (this.analyzer === node) onFailure(new Error('Audio analysis stopped. Start capture again.'))
    }
    this.input.connect(node)
    // Mobile browsers may interrupt the context while the page is hidden.
    if (this.context.state !== 'running') {
      void this.context.resume().catch(error => {
        if (this.analyzer === node) onFailure(error)
      })
    }
  }

  disconnect() {
    this.input?.disconnect()
    if (this.analyzer) {
      this.analyzer.onprocessorerror = null
      this.analyzer.port.onmessage = null
      this.analyzer.port.postMessage(null)
      this.analyzer.port.close()
      this.analyzer = undefined
    }
    this.timeline.reset()
  }

  dispose() {
    this.disconnect()
    this.input = undefined
    void this.context.close()
  }
}
