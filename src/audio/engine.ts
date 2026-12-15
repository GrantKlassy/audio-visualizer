import workletUrl from './analysis.worklet.ts?worker&url'
import { envelope, type Envelope } from './analysis'
import { capture, isCapture, stopStream, type Capture } from './capture'
import { demoBuffer, syncBuffer } from './signals'
import { Timeline } from './timeline'

export type Source = 'demo' | 'file' | 'sync' | Capture
export const names: Record<Source, string> = {
  demo: 'Afterglow', sync: 'Sync test', file: 'Local file', tab: 'Browser tab',
  system: 'System audio', microphone: 'Microphone',
}

interface Status {
  kind: Source
  title: string
  playing: boolean
  pending: boolean
  error?: string
}

const initial: Status = { kind: 'demo', title: names.demo, playing: false, pending: false }

function describe(error: unknown, kind: Source) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return isCapture(kind)
      ? 'Capture canceled or permission denied. Try a file or allow access and try again.'
      : 'Playback blocked. Press play to try again.'
    if (error.name === 'InvalidStateError') return 'Audio device unavailable. Check your output and try again.'
    if (error.name === 'NotFoundError') return 'No audio input found. Choose a different source.'
    if (error.name === 'NotSupportedError') return 'Unsupported audio format. Try a different file.'
    return 'Could not start this audio source. Try a different input.'
  }
  return error instanceof Error ? error.message : 'Audio unavailable in this browser.'
}

export class AudioEngine {
  readonly timeline = new Timeline()
  private ctx?: AudioContext
  private ready?: Promise<void>
  private input?: AudioNode
  private analyzer?: AudioWorkletNode
  private output?: GainNode
  private delay?: DelayNode
  private element?: HTMLAudioElement
  private stream?: MediaStream
  private loop?: AudioBufferSourceNode
  private demo?: Promise<AudioBuffer>
  private generation = 0
  private status = initial
  private listeners = new Set<() => void>()
  private volume = 0.68
  private offset = 0
  private settings = envelope
  private visible = true
  private loopStarted = false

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
  get position() { return this.element?.currentTime ?? 0 }
  get duration() { return this.element?.duration || 0 }

  sample() {
    return this.timeline.sample(this.clock - Math.max(0, this.offset) / 1000)
  }

  setVolume(value: number) {
    this.volume = value
    this.output?.gain.setTargetAtTime(value, this.clock, 0.008)
  }

  setEnvelope(value: Envelope) {
    this.settings = value
    this.analyzer?.port.postMessage(value)
  }

  // Positive offsets hold features. To lead local audio, explicitly delay
  // only the listening branch. Live sources cannot be predicted or delayed.
  setOffset(ms: number) {
    this.offset = ms
    if (!this.output || !this.ctx) return
    if (ms < 0 && !this.delay) {
      this.delay = this.ctx.createDelay(0.25)
      this.output.disconnect()
      this.output.connect(this.delay).connect(this.ctx.destination)
    }
    if (ms >= 0 && this.delay) {
      this.delay.disconnect()
      this.delay = undefined
      this.output.disconnect()
      this.output.connect(this.ctx.destination)
    }
    if (this.delay) this.delay.delayTime.value = -ms / 1000
  }

  seek(seconds: number) {
    if (this.element && Number.isFinite(this.duration)) {
      this.element.currentTime = Math.min(this.duration, Math.max(0, seconds))
      this.timeline.reset()
    }
  }

  private fail(error: unknown, kind: Source) {
    this.release()
    this.notify({ ...initial, error: describe(error, kind) })
  }

  stop = () => {
    this.release()
    this.notify(initial)
  }

  private release(suspend = true) {
    this.generation++
    this.analyzer?.port.close()
    this.analyzer?.disconnect()
    this.input?.disconnect()
    this.output?.disconnect()
    this.delay?.disconnect()
    if (this.loopStarted) this.loop?.stop()
    this.loopStarted = false
    if (this.stream) stopStream(this.stream)
    if (this.element) {
      this.element.onended = this.element.onerror = null
      this.element.pause()
      URL.revokeObjectURL(this.element.src)
      this.element.removeAttribute('src')
      this.element.load()
    }
    this.input = this.analyzer = this.output = this.loop = this.delay = undefined
    this.stream = this.element = undefined
    this.timeline.reset()
    if (suspend && this.ctx?.state === 'running') void this.ctx.suspend()
  }

  async select(kind: Source, file?: File) {
    this.release(false)
    const id = this.generation
    const selected = { kind, title: file?.name || names[kind], playing: false, pending: true }
    this.notify(selected)
    try {
      if (!window.AudioContext || !window.AudioWorkletNode || !window.isSecureContext) {
        throw new Error('Audio needs HTTPS or localhost and a browser with AudioWorklet support.')
      }
      const ctx = this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
      // Both permission and resume must start within the activating gesture.
      const resume = ctx.resume()
      const module = this.ready ??= ctx.audioWorklet.addModule(workletUrl).catch(error => {
        this.ready = undefined
        throw error
      })
      let source: Promise<void> | undefined
      if (isCapture(kind)) {
        source = capture(kind).then(stream => {
          if (id !== this.generation) return stopStream(stream)
          this.stream = stream
          const audio = stream.getAudioTracks()[0]
          audio.addEventListener('ended', () => {
            if (id === this.generation) this.stop()
          }, { once: true })
          this.input = ctx.createMediaStreamSource(stream)
        })
      } else {
        this.output = ctx.createGain()
        this.output.gain.value = this.volume
        this.output.connect(ctx.destination)
        this.setOffset(this.offset)
        if (file) {
          const element = this.element = new Audio(URL.createObjectURL(file))
          this.input = ctx.createMediaElementSource(element)
          this.input.connect(this.output)
          element.onended = () => {
            if (id === this.generation) this.pause()
          }
          element.onerror = () => {
            if (id === this.generation) this.fail(new Error('Could not decode this file. Try another format.'), kind)
          }
          source = element.play()
        } else {
          const buffer = kind === 'demo' ? this.demo ??= demoBuffer(ctx) : syncBuffer(ctx)
          source = Promise.resolve(buffer).then(data => {
            if (id !== this.generation) return
            this.input = this.loop = ctx.createBufferSource()
            this.loop.buffer = data
            this.loop.loop = true
            this.loop.connect(this.output!)
          })
        }
      }
      await Promise.all([resume, module, source])
      if (id !== this.generation) return
      this.enableAnalysis()
      if (this.loop) {
        this.loop.start()
        this.loopStarted = true
      }
      this.notify({ ...selected, playing: true, pending: false })
    } catch (error) {
      if (id === this.generation) this.fail(error, kind)
    }
  }

  private enableAnalysis() {
    if (!this.ctx || !this.input || !this.visible || this.analyzer) return
    const node = this.analyzer = new AudioWorkletNode(this.ctx, 'aether-analysis', {
      channelCount: 2, channelCountMode: 'clamped-max', outputChannelCount: [1],
    })
    node.port.postMessage(this.settings)
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (this.analyzer === node && this.status.playing) this.timeline.push(data)
    }
    node.onprocessorerror = () => {
      if (this.analyzer === node) this.fail(new Error('Audio analysis stopped. Start the source again.'), this.status.kind)
    }
    this.input.connect(node).connect(this.ctx.destination)
  }

  setVisible(visible: boolean) {
    this.visible = visible
    if (!visible && this.analyzer) {
      this.input?.disconnect(this.analyzer)
      this.analyzer.disconnect()
      this.analyzer.port.close()
      this.analyzer = undefined
      this.timeline.reset()
    } else if (visible && this.status.playing) {
      try {
        this.enableAnalysis()
      } catch (error) {
        this.fail(error, this.status.kind)
      }
    }
  }

  private pause() {
    this.element?.pause()
    void this.ctx?.suspend()
    this.timeline.reset()
    this.notify({ ...this.status, playing: false })
  }

  toggle = async () => {
    const { kind, playing, pending } = this.status
    if (isCapture(kind) || pending) return this.stop()
    if (playing) return this.pause()
    if (!this.ctx || !this.input) return this.select(kind)
    const id = this.generation
    try {
      await Promise.all([this.ctx.resume(), this.element?.play()])
      if (id !== this.generation) return
      this.enableAnalysis()
      this.notify({ ...this.status, playing: true })
    } catch (error) {
      if (id === this.generation) this.fail(error, kind)
    }
  }

  dispose() {
    this.release()
    void this.ctx?.close()
    this.ctx = this.demo = this.ready = undefined
  }
}
