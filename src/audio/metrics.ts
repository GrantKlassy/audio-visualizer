// The worklet posts a fixed-size snapshot. All times use the AudioContext clock.
export const Metric = {
  time: 0, amplitude: 1, peak: 2, rms: 3, bass: 4, mid: 5, treble: 6, transient: 7,
  blocks: 8, frames: 9, shortFFTs: 10, longFFTs: 11, onsetTime: 12, punch: 13, count: 14,
} as const
