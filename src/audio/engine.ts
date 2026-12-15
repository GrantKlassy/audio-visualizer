import workletUrl from './analysis.worklet.ts?worker&url'
import { envelope, type Envelope } from './analysis'
import { canCapture, capture } from './capture'
import { frequencies, type FrequencyRange } from './metrics'
import { Timeline } from './timeline'

interface Status {
  sharing: boolean
  pending: boolean
  error?: string
}

const initial: Status = { sharing: false, pending: false }

function describe(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Sharing canceled or permission denied. Try again to share system audio.'
    if (error.name === 'InvalidStateError') return 'Focus this page and try sharing system audio again.'
    if (error.name === 'NotFoundError') return 'No screen is available to share.'
    if (error.name === 'NotReadableError') return 'Check screen sharing permissions in your system settings.'
  } else if (error instanceof Error) return error.message
  return 'Could not start system audio. Please try again.'
}

export class AudioEngine {
  readonly timeline = new Timeline()
  private ctx?: AudioContext
  private track?: MediaStreamTrack
  private input?: MediaStreamAudioSourceNode
  private analyzer?: AudioWorkletNode
  private status = initial
  private listeners = new Set<() => void>()
  private settings = { ...envelope, ...frequencies }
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

  get rate() { return this.ctx?.sampleRate ?? 0 }
  get clock() { return this.ctx?.currentTime ?? 0 }

  sample() {
    return this.timeline.sample(this.clock)
  }

  configure(value: Envelope | FrequencyRange) {
    this.settings = { ...this.settings, ...value }
    this.analyzer?.port.postMessage(this.settings)
  }

  start = async () => {
    if (this.status.pending || this.status.sharing) return
    if (!canCapture()) return this.fail(new Error('System audio sharing requires HTTPS and a supported browser.'))
    this.notify({ ...initial, pending: true })
    let ctx: AudioContext | undefined
    try {
      // Each share owns a fresh context. Its identity also guards late grants
      // when a user cancels the chooser and starts another share.
      ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' })
      // Resume before the browser's sharing picker consumes user activation.
      const resume = ctx.resume()
      const source = capture().then(track => {
        if (ctx !== this.ctx) return track.stop()
        this.track = track
        track.onended = this.stop
      })
      await Promise.all([source, resume, ctx.audioWorklet.addModule(workletUrl)])
      if (ctx !== this.ctx) return
      if (this.track?.readyState !== 'live') return this.stop()
      this.input = ctx.createMediaStreamSource(new MediaStream([this.track]))
      this.enableAnalysis()
      this.notify({ sharing: true, pending: false })
    } catch (error) {
      if (ctx === this.ctx) this.fail(error)
    }
  }

  private enableAnalysis() {
    if (!this.ctx || !this.input || !this.visible || this.analyzer) return
    // A sink with no outputs cannot route the capture back to the speakers.
    const node = this.analyzer = new AudioWorkletNode(this.ctx, 'audio-analysis', {
      channelCount: 2, channelCountMode: 'clamped-max', numberOfOutputs: 0,
    })
    node.port.postMessage(this.settings)
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (this.analyzer === node) this.timeline.push(data)
    }
    node.onprocessorerror = () => {
      if (this.analyzer === node) this.fail(new Error('Audio analysis stopped. Share system audio again.'))
    }
    this.input.connect(node)
  }

  private disableAnalysis() {
    this.input?.disconnect()
    this.analyzer?.port.close()
    this.analyzer = undefined
    this.timeline.reset()
  }

  setVisible(visible: boolean) {
    this.visible = visible
    if (!visible) this.disableAnalysis()
    else if (this.status.sharing) {
      try {
        this.enableAnalysis()
      } catch (error) {
        this.fail(error)
      }
    }
  }

  private release() {
    this.disableAnalysis()
    this.input = undefined
    if (this.track) {
      this.track.onended = null
      this.track.stop()
      this.track = undefined
    }
    void this.ctx?.close()
    this.ctx = undefined
  }

  private fail(error: unknown) {
    this.release()
    this.notify({ ...initial, error: describe(error) })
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
