import { frequencies, type FrequencyRange } from './metrics'

const fftScale = (rate: number) => rate > 64000 ? 2 : 1
export const shortSize = (rate: number) => 512 * fftScale(rate)
export const longSize = (rate: number) => 2048 * fftScale(rate)
export const subSize = 512
export const subStride = (rate: number) => 12 * fftScale(rate)

export const envelope = { attackMs: 1, releaseMs: 20 }
export type Envelope = typeof envelope
export type AnalysisSettings = Envelope & FrequencyRange & { kickThreshold: number, master: number }
export const analysisDefaults: AnalysisSettings = { ...envelope, ...frequencies, kickThreshold: 30, master: 100 }
