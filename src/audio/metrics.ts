// Five columns per octave with 31.25 Hz at index 1 and 16 kHz at index 46.
export const columns = 48
export const centerHz = (column: number) => 31.25 * 2 ** ((column - 1) / 5)

// The worklet posts a fixed-size snapshot. All times use the AudioContext clock.
export const Metric = {
  time: 0, amplitude: 1, peak: 2, rms: 3, bass: 4, mid: 5, treble: 6, transient: 7,
  blocks: 8, frames: 9, shortFFTs: 10, longFFTs: 11, onsetTime: 12, punch: 13, spectrum: 14, count: 14 + columns,
} as const
