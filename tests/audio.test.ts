import { expect, test } from 'vitest'
import { Analysis } from '../src/audio/analysis'
import { analysisDefaults, longSize } from '../src/audio/settings'
import { Spectrum } from '../src/audio/fft'
import { centerHz, columns, frequencies, Metric as M } from '../src/audio/metrics'
import { Timeline } from '../src/audio/timeline'

function analyze(rate: number, signal: (time: number) => number, anti = false, size = 128) {
  const dsp = new Analysis(rate)
  const left = new Float32Array(size)
  const right = new Float32Array(size)
  const frames: Float32Array[] = []
  for (let i = 0; i < rate * 0.4; i += size) {
    for (let j = 0; j < left.length; j++) {
      left[j] = signal((i + j) / rate)
      right[j] = anti ? -left[j] : left[j]
    }
    if (dsp.process(left, right, (i + size) / rate)) frames.push(dsp.values.slice())
  }
  return frames
}

const sine = (t: number, hz: number) => Math.sin(t * hz * Math.PI * 2)

function tone(rate: number, frequency: number, amplitude = 0.5, anti = false) {
  return analyze(rate, t => amplitude * sine(t, frequency), anti).at(-1)!
}

test.each([44100, 48000, 96000])('log spectrum places tones under the labeled bars at %i Hz', rate => {
  for (const hz of [38, 50, 125, 250, 500, 1000, 8000, 16000]) {
    const column = Math.floor(columns * Math.log(hz / 14) / Math.log(24000 / 14))
    const bars = tone(rate, hz).subarray(M.spectrum)
    expect(bars.length).toBe(columns)
    expect(bars[column]).toBeGreaterThan(0.7)
    expect(Math.abs(bars.indexOf(Math.max(...bars)) - column)).toBeLessThanOrEqual(hz >= 4000 ? 1 : 4)
    expect(bars[(column + 70) % columns]).toBeLessThan(0.08)
  }
  expect(tone(rate, 0).subarray(M.spectrum).every(value => value === 0)).toBe(true)
})

test.each([44100, 48000, 96000, 192000])('extended treble range respects the sample limit at %i Hz', rate => {
  const dsp = new Analysis(rate)
  const range = { minHz: 20000, maxHz: 96000 }
  dsp.configure({ ...analysisDefaults, ...range })
  const block = new Float32Array(128)
  const toneHz = rate / 2 * 0.99
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < block.length; j++) block[j] = 0.5 * sine((i * block.length + j) / rate, toneHz)
    dsp.process(block, block, (i + 1) * block.length / rate)
  }
  const bars = dsp.values.subarray(M.spectrum)
  const target = Math.floor(columns * Math.log(toneHz / range.minHz) / Math.log(range.maxHz / range.minHz))
  expect(bars[target]).toBeGreaterThan(0.8)
  for (let i = 0; i < columns; i++) {
    if (centerHz(i, range) >= rate / 2) expect(bars[i]).toBe(0)
  }
})

test('a 1 ms release starts on the first silent block even with bass still in the FFT window', () => {
  const dsp = new Analysis(48000, { attackMs: 1, releaseMs: 1 })
  const block = new Float32Array(128)
  for (let i = 0; i < 90; i++) {
    for (let j = 0; j < block.length; j++) block[j] = sine((i * block.length + j) / 48000, 48)
    dsp.process(block, block, (i + 1) * 128 / 48000)
  }
  expect(Math.max(...dsp.values.subarray(M.spectrum))).toBeGreaterThan(0.8)
  block.fill(0)
  dsp.process(block, block, 91 * 128 / 48000)
  expect(Math.max(...dsp.values.subarray(M.spectrum))).toBeLessThan(0.07)
})

test.each([44100, 48000, 96000])('band selectivity and levels at %i Hz', rate => {
  for (const [hz, dominant] of [[26, M.bass], [72, M.bass], [990, M.mid], [8000, M.treble]]) {
    const values = tone(rate, hz)
    for (const index of [M.bass, M.mid, M.treble]) {
      if (index === dominant) expect(values[index]).toBeGreaterThan(0.8)
      else expect(values[index]).toBeLessThan(0.18)
    }
    expect(values[M.amplitude]).toBeGreaterThan(0.8)
  }
})

test.each([[44100, 64], [48000, 128], [96000, 256]])(
  'sub-bass hits before the long FFT and holds without retriggering at %i Hz in %i-frame blocks',
  (rate, size) => {
    const frames = analyze(rate, t => 0.6 * sine(t, 38), true, size)
    const hit = frames.find(f => f[M.punch] > 0.8)!
    expect(hit[M.time]).toBeLessThan(0.012)
    expect(hit[M.longFFTs]).toBe(0)
    const held = frames.filter(f => f[M.time] > 0.25)
    expect(Math.min(...held.map(f => f[M.bass]))).toBeGreaterThan(0.85)
    expect(Math.max(...held.map(f => f[M.punch]))).toBeLessThan(0.05)
  },
)

test('quiet bands stay quiet under louder tones, including high attacks over a weak bassline', () => {
  const lows = analyze(48000, t => 0.5 * sine(t, 46) + 0.03 * sine(t, 8000))
  const highs = analyze(48000, t => 0.03 * sine(t, 46) + 0.5 * sine(t, 8000))
  expect(lows.at(-1)![M.bass]).toBeGreaterThan(0.85)
  expect(lows.at(-1)![M.treble]).toBeLessThan(0.2)
  expect(highs.at(-1)![M.treble]).toBeGreaterThan(0.85)
  expect(highs.at(-1)![M.bass]).toBeLessThan(0.2)
  expect(Math.max(...highs.map(f => f[M.punch]))).toBe(0)
  expect(analyze(48000, () => 0.5).at(-1)![M.bass]).toBeLessThan(0.03)
})

test('a second kick punches through a continuous high end after a short gap', () => {
  const frames = analyze(48000, t => {
    const kick = 0.7 * sine(t, 60) * Math.exp(-18 * (t % 0.2))
    return kick + 0.14 * sine(t, 8400)
  })
  const before = frames.find(f => f[M.time] > 0.19)!
  const second = frames.filter(f => f[M.time] > 0.2 && f[M.time] < 0.215)
  expect(before[M.punch]).toBeLessThan(0.12)
  expect(Math.max(...second.map(f => f[M.punch]))).toBeGreaterThan(0.8)
})

test('window power, circular wrap, RMS, peak and out-of-phase input', () => {
  const buffer = Float32Array.from({ length: 2048 }, (_, i) => 0.5 * Math.sin(i * Math.PI / 8))
  const fft = new Spectrum(2048, 48000)
  fft.analyze(buffer, 499)
  expect(fft.band(2800, 3200)).toBeCloseTo(Math.SQRT1_2 * 0.5, 5)
  expect(fft.band(20, 300)).toBeLessThan(1e-6)
  const v = tone(48000, 1500, 0.5, true)
  expect(v[M.peak]).toBe(0.5)
  expect(v[M.rms]).toBeCloseTo(Math.SQRT1_2 * 0.5, 5)
  expect(v[M.mid]).toBeGreaterThan(0.9)
  expect(v[M.transient]).toBeLessThan(0.01)
  expect(tone(48000, 1500, 0.022)[M.mid]).toBeGreaterThan(0.8)
})

test('one-sample attacks publish immediately, before either transform', () => {
  const dsp = new Analysis(48000)
  const block = new Float32Array(128)
  block[127] = 0.8
  expect(dsp.process(block, block, 128 / 48000)).toBe(true)
  expect(dsp.values[M.shortFFTs]).toBe(0)
  expect(dsp.values[M.longFFTs]).toBe(0)
  expect(dsp.values[M.transient]).toBe(1)
  expect(dsp.values[M.onsetTime]).toBeCloseTo(128 / 48000)
  block.fill(0)
  for (let i = 1; i < 400; i++) dsp.process(block, block, (i + 1) * 128 / 48000)
  expect(dsp.values[M.transient]).toBeLessThan(0.001)
  expect(dsp.values[M.amplitude]).toBeLessThan(0.001)
  expect(dsp.values[M.shortFFTs]).toBe(200)
  expect(dsp.values[M.longFFTs]).toBe(400 * 128 / (longSize(48000) / 2))
})

test('a detected impulse is available at its timestamp with no extra delay', () => {
  const dsp = new Analysis(48000)
  const queue = new Timeline()
  const block = new Float32Array(128)
  for (let i = 0; i < 120; i++) {
    block[127] = i === 29 ? 0.8 : 0
    if (dsp.process(block, block, (i + 1) * block.length / 48000)) queue.push(dsp.values)
  }
  expect(queue.sample(0.079)[M.transient]).toBe(0)
  expect(queue.sample(0.080)[M.transient]).toBe(1)
  expect(queue.sample(0.310)[M.transient]).toBeLessThan(0.05)
})

test('volume follows absolute stereo RMS with 1 ms attack and configurable release down to 1 ms', () => {
  const dsp = new Analysis(48000)
  const block = new Float32Array(48).fill(0.5)
  dsp.process(block, block, 0.001)
  const first = dsp.values[M.volume]
  expect(first).toBeCloseTo(0.5 * (1 - Math.exp(-1)), 5)
  block.fill(0)
  dsp.process(block, block, 0.002)
  expect(dsp.values[M.volume]).toBeCloseTo(first * Math.exp(-1 / 20), 5)
  dsp.configure({ ...analysisDefaults, releaseMs: 1 })
  dsp.process(block, block, 0.003)
  expect(dsp.values[M.volume]).toBeCloseTo(first * Math.exp(-1 / 20 - 1), 5)
  expect(tone(48000, 1500, 0.5, true)[M.volume]).toBeCloseTo(0.5 / Math.SQRT2)
  expect(tone(48000, 1500, 0.05)[M.volume]).toBeCloseTo(0.05 / Math.SQRT2)
})

test('envelope settings change attack and release independently of onset', () => {
  const fast = new Analysis(48000, { attackMs: 1, releaseMs: 20 })
  const slow = new Analysis(48000, { attackMs: 50, releaseMs: 200 })
  const block = new Float32Array(64).fill(0.4)
  for (const dsp of [fast, slow]) dsp.process(block, block, 0.001)
  expect(fast.values[M.amplitude]).toBeGreaterThan(slow.values[M.amplitude])
  expect(fast.values[M.transient]).toEqual(slow.values[M.transient])
  for (let i = 1; i <= 300; i++) {
    if (i === 200) block.fill(0)
    for (const dsp of [fast, slow]) dsp.process(block, block, (i + 1) * 64 / 48000)
  }
  expect(fast.values[M.amplitude]).toBeLessThan(slow.values[M.amplitude])
})

test('audio-time selection preserves attacks, wraps, avoids future and stale frames', () => {
  const queue = new Timeline()
  const values = new Float32Array(M.count)
  for (let i = 1; i <= 300; i++) {
    values[M.time] = i / 200
    values[M.transient] = i === 298 ? 1 : 0
    values[M.punch] = i === 299 ? 0.75 : 0
    queue.push(values)
  }
  expect(queue.sample(1.202)[M.time]).toBeCloseTo(1.2)
  expect(queue.sample(1.4801)[M.transient]).toBe(0)
  const frame = queue.sample(1.5)
  expect(frame[M.transient]).toBe(1)
  expect(frame[M.punch]).toBe(0.75)
  const next = queue.sample(1.51)
  expect(next[M.transient]).toBe(0)
  expect(next[M.punch]).toBe(0)
  expect(queue.sample(1.8)[M.time]).toBe(0)
  queue.reset()
  expect(queue.sample(1.5)[M.time]).toBe(0)
})

test.each([44100, 48000, 96000])('six fixed bands survive retuning the bar display at %i Hz', rate => {
  const bands = [M.sub, M.upperBass, M.lowMid, M.body, M.presence, M.treble]
  for (const [i, hz] of [34, 148, 350, 1100, 3000, 8000].entries()) {
    const dsp = new Analysis(rate)
    dsp.configure({ ...analysisDefaults, minHz: 5000, maxHz: 12000 })
    const block = new Float32Array(128)
    for (let n = 0; n < rate * 0.3; n += block.length) {
      for (let j = 0; j < block.length; j++) block[j] = 0.07 * sine((n + j) / rate, hz)
      dsp.process(block, block, (n + block.length) / rate)
    }
    const levels = bands.map(band => dsp.values[band])
    expect(levels[i]).toBeGreaterThan(0.8)
    expect(Math.max(...levels.filter((_, j) => j !== i))).toBeLessThan(0.22)
  }
})

test('waveform contour preserves polarity and wraps with the analysis ring', () => {
  const wave = tone(48000, 375, 0.4, true).subarray(M.wave, M.spectrum)
  const quiet = tone(48000, 375, 0.02).subarray(M.wave, M.spectrum)
  expect(wave).toHaveLength(32)
  for (let i = 0; i < wave.length; i++) {
    expect(wave[i]).toBeCloseTo(wave[i % 8], 4)
    expect(wave[i]).toBeCloseTo(-wave[(i + 4) % 8], 4)
    expect(wave[i]).toBeCloseTo(quiet[i], 4)
  }
  expect(Math.max(...wave)).toBe(1)
  expect(Math.min(...wave)).toBe(-1)
})

test('flux reacts to a pitch change at constant level and survives a skipped hop', () => {
  const frames = analyze(48000, t => 0.4 * sine(t, t < 0.2 ? 750 : 3000))
  const queue = new Timeline()
  for (const frame of frames) queue.push(frame)
  expect(queue.sample(0.19)[M.flux]).toBeLessThan(0.01)
  expect(queue.sample(0.225)[M.flux]).toBeGreaterThan(0.4)
  expect(queue.sample(0.245)[M.flux]).toBeLessThan(0.01)
})

test.each([44100, 48000, 96000])('bass onsets under sustained notes are distinct from high attacks at %i Hz', rate => {
  const strikes = (signal: (t: number) => number) => {
    const frames = analyze(rate, signal)
    return frames.filter((f, i) => f[M.bassTime] && f[M.bassTime] !== frames[i - 1]?.[M.bassTime])
  }
  const kick = (t: number, hz: number) => t < 0.2 ? 0 : sine(t - 0.2, hz) * Math.exp(-13 * (t - 0.2))
  for (const mix of [
    (t: number) => 0.3 * sine(t, 1300) + 0.085 * kick(t, 70),
    (t: number) => 0.26 * sine(t, 45) + 0.33 * sine(t, 980) + 0.23 * kick(t, 114),
  ]) {
    const hits = strikes(mix).filter(frame => frame[M.bassTime] > 0.1)
    expect(hits).toHaveLength(1)
    expect(hits[0][M.bassTime]).toBeGreaterThanOrEqual(0.2)
    expect(hits[0][M.bassTime]).toBeLessThan(0.218)
    expect(hits[0][M.bassStrength]).toBeGreaterThanOrEqual(0.29)
  }
  expect(strikes(t => 0.55 * sine(t, 29))).toHaveLength(1)
  expect(strikes(t => 0.4 * kick(t, 7400))).toHaveLength(0)
})

test('the kick threshold can isolate louder hits without changing the spectrum range', () => {
  const dsp = new Analysis(48000), block = new Float32Array(128)
  dsp.configure({ ...analysisDefaults, kickThreshold: 80 })
  for (let i = 0; i < 48000; i += block.length) {
    if (i < 24000 && i + block.length >= 24000) dsp.configure(analysisDefaults)
    for (let j = 0; j < block.length; j++) {
      const t = (i + j) / 48000, age = t % 0.5 - 0.25
      block[j] = 0.3 * sine(t, 1300) + (age < 0 ? 0 : 0.085 * sine(age, 70) * Math.exp(-13 * age))
    }
    dsp.process(block, block, (i + block.length) / 48000)
    if (i < 36000) expect(dsp.values[M.bassTime]).toBe(0)
  }
  expect(dsp.values[M.bassTime]).toBeCloseTo(0.76, 2)
  expect(dsp.values[M.maxHz]).toBe(frequencies.maxHz)
})
