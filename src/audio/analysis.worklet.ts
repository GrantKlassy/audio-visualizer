/// <reference types="audioworklet" />
import { Analysis, type Envelope } from './analysis'

class FeatureProcessor extends AudioWorkletProcessor {
  private readonly dsp = new Analysis(sampleRate)

  constructor() {
    super()
    this.port.onmessage = ({ data }: MessageEvent<Envelope>) => this.dsp.configure(data)
  }

  process(inputs: Float32Array[][]) {
    const channels = inputs[0]
    if (channels.length) {
      const left = channels[0]
      if (this.dsp.process(left, channels[1] ?? left, currentTime + left.length / sampleRate)) {
        // Structured clone copies just the fixed feature vector. Outputs stay
        // zero-filled, including when the input is a live capture stream.
        this.port.postMessage(this.dsp.values)
      }
    }
    return false
  }
}

registerProcessor('aether-analysis', FeatureProcessor)
