// Always sample the selected range at full resolution. The display can
// group these readings without renegotiating the worklet message format.
export const columns = 200
export const frequencies = { minHz: 10, maxHz: 20000 }
export type FrequencyRange = typeof frequencies
export function centerHz(column: number, { minHz, maxHz }: FrequencyRange) {
  return minHz * (maxHz / minHz) ** ((column + 0.5) / columns)
}

// The worklet posts a fixed-size snapshot. All times use the AudioContext clock.
export const Metric = {
  time: 0, amplitude: 1, peak: 2, rms: 3, bass: 4, mid: 5, treble: 6, transient: 7,
  blocks: 8, frames: 9, shortFFTs: 10, longFFTs: 11, onsetTime: 12, punch: 13,
  volume: 14, minHz: 15, maxHz: 16, spectrum: 17, count: 17 + columns,
} as const

// Borrowed until the next sample. Consumers can read the same values without
// owning the worklet, the timeline or a copy of the feature vector.
export type Features = ArrayLike<number>
export interface AudioFrame {
  readonly features: Features
  readonly live: boolean
  readonly clock: number
  readonly rate: number
}
