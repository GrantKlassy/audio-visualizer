import { expect, test } from 'vitest'
import { Analysis, longSize } from '../src/audio/analysis'
import { Spectrum } from '../src/audio/fft'
import { Metric as M } from '../src/audio/metrics'
import { Timeline } from '../src/audio/timeline'

function tone(rate: number, frequency: number, amplitude = 0.5, anti = false) {
  const dsp = new Analysis(rate)
  const left = new Float32Array(128)
  const right = new Float32Array(128)
  for (let i = 0; i < Math.ceil(rate * 0.4 / 128); i++) {
    for (let j = 0; j < left.length; j++) {
      left[j] = amplitude * Math.sin((i * 128 + j) * frequency * Math.PI * 2 / rate)
      right[j] = anti ? -left[j] : left[j]
    }
    dsp.process(left, right, (i + 1) * 128 / rate)
  }
  return dsp.values
}

test.each([44100, 48000, 96000])('band selectivity and levels at %i Hz', rate => {
  for (const [hz, dominant] of [[72, M.bass], [990, M.mid], [8000, M.treble]]) {
    const values = tone(rate, hz)
    for (const index of [M.bass, M.mid, M.treble]) {
      if (index === dominant) expect(values[index]).toBeGreaterThan(0.8)
      else expect(values[index]).toBeLessThan(0.18)
    }
    expect(values[M.amplitude]).toBeGreaterThan(0.8)
  }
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
    queue.push(values)
  }
  expect(queue.sample(1.202)[M.time]).toBeCloseTo(1.2)
  expect(queue.sample(1.4801)[M.transient]).toBe(0)
  expect(queue.sample(1.5)[M.transient]).toBe(1)
  expect(queue.sample(1.51)[M.transient]).toBe(0)
  expect(queue.sample(1.8)[M.time]).toBe(0)
  queue.reset()
  expect(queue.sample(1.5)[M.time]).toBe(0)
})
