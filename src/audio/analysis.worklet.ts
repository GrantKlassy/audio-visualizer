/// <reference types="audioworklet" />
import { Analysis, type AnalysisSettings } from './analysis'

class FeatureProcessor extends AudioWorkletProcessor {
  private readonly dsp = new Analysis(sampleRate)

  constructor() {
    super()
    this.port.onmessage = ({ data }: MessageEvent<AnalysisSettings>) => this.dsp.configure(data)
  }

  process(inputs: Float32Array[][]) {
    const channels = inputs[0]
    if (channels.length) {
      const left = channels[0]
      if (this.dsp.process(left, channels[1] ?? left, currentTime + left.length / sampleRate)) {
        // Copy only the fixed feature vector.
        this.port.postMessage(this.dsp.values)
      }
    }
    return false
  }
}

registerProcessor('audio-analysis', FeatureProcessor)
