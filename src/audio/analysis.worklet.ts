/// <reference types="audioworklet" />
import { Analysis } from './analysis'
import type { AnalysisSettings } from './settings'

class FeatureProcessor extends AudioWorkletProcessor {
  private readonly dsp = new Analysis(sampleRate)
  private running = true

  constructor() {
    super()
    this.port.onmessage = ({ data }: MessageEvent<AnalysisSettings | null>) => {
      if (data === null) {
        this.running = false
        this.port.close()
      } else this.dsp.configure(data)
    }
  }

  process(inputs: Float32Array[][]) {
    if (!this.running) return false
    const channels = inputs[0]
    if (channels.length) {
      const left = channels[0]
      if (this.dsp.process(left, channels[1] ?? left, currentTime + left.length / sampleRate)) {
        // Copy only the fixed feature vector.
        this.port.postMessage(this.dsp.values)
      }
    }
    // WebKit can retire a zero-output node on the first false, before
    // capture has delivered even one complete analysis window.
    return true
  }
}

registerProcessor('audio-analysis', FeatureProcessor)
