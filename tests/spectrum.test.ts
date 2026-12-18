import { expect, test } from 'vitest'
import { Analysis } from '../src/audio/analysis'
import { analysisDefaults } from '../src/audio/settings'
import { columns, Metric } from '../src/audio/metrics'
import { History, segments } from '../src/presets/spectrum/history'
import { defaults } from '../src/presets/spectrum/settings'

test.each([28, 38, 48, 65])('%i Hz bass has room to rise from the left edge, including the initial kick', hz => {
  const dsp = new Analysis(48000)
  const history = new History()
  const display = { ...defaults, bars: 200 }
  const block = new Float32Array(128)
  let edge = 0, hit = 0
  for (let i = 0; i < 100; i++) {
    for (let j = 0; j < block.length; j++) block[j] = 0.6 * Math.sin(2 * Math.PI * hz * (i * 128 + j) / 48000)
    if (!dsp.process(block, block, (i + 1) * 128 / 48000)) continue
    history.update(dsp.values, display, true)
    edge = Math.max(edge, history.data[0])
    if (i < 5) hit = Math.max(hit, ...history.data.subarray(0, 80))
  }
  // At 14 Hz the first bin is one octave below our lowest test tone.
  expect(edge).toBeLessThanOrEqual(segments * 0.1)
  expect(hit).toBeGreaterThan(25)
  const front = history.data.subarray(0, 200)
  const peak = front.indexOf(Math.max(...front))
  const target = columns * Math.log(hz / defaults.minHz) / Math.log(defaults.maxHz / defaults.minHz)
  expect(Math.abs(peak - target)).toBeLessThan(4)
  expect(peak).toBeGreaterThanOrEqual(16)
  expect(front[peak]).toBeGreaterThan(23)
  expect(front[peak - 16]).toBeLessThan(front[peak] / 2)
  expect(front[peak + 16]).toBeLessThan(front[peak] / 2)
})

const kickBar = Math.floor(defaults.bars * Math.log(55 / defaults.minHz) / Math.log(defaults.maxHz / defaults.minHz))

test('changing the frequency range clears stale rows and keeps punch tied to Hz', () => {
  const dsp = new Analysis(48000)
  const history = new History()
  const display = { ...defaults, bars: 200, minHz: 20, maxHz: 200 }
  dsp.values[Metric.punch] = 1
  history.update(dsp.values, defaults, true)
  expect(history.data[kickBar]).toBe(segments)
  history.update(dsp.values, display, true)
  expect(history.data.every(value => !value)).toBe(true)
  dsp.configure({ ...analysisDefaults, ...display })
  history.update(dsp.values, display, true)
  expect(history.data[87]).toBe(segments)
  expect(history.data[0]).toBe(0)
  display.minHz = 2000
  display.maxHz = 5000
  dsp.configure({ ...analysisDefaults, ...display })
  history.update(dsp.values, display, true)
  expect(history.data.every(value => !value)).toBe(true)
})

test('sharing clears the idle display and adjustable kick response leads the spectrum', () => {
  const history = new History()
  const frame = new Float32Array(Metric.count)
  frame[Metric.minHz] = defaults.minHz
  frame[Metric.maxHz] = defaults.maxHz
  history.update(frame, defaults, false)
  const idle = history.data.slice()
  expect(history.update(frame, defaults, false)).toBe(false)
  history.update(frame, defaults, true)
  expect(history.data.every(value => value === 0)).toBe(true)
  frame[Metric.time] = 0.008
  frame[Metric.punch] = 1
  history.update(frame, defaults, true)
  expect(history.data[kickBar]).toBe(segments)
  expect(history.data[84]).toBe(0)
  history.update(frame, { ...defaults, bassPunch: 0 }, true)
  expect(history.data[kickBar]).toBe(0)
  history.update(frame, defaults, false)
  expect(history.data).toEqual(idle)
})

test('extending the idle scale leaves room beyond the treble instead of repeating the last bar', () => {
  const history = new History()
  const frame = new Float32Array(Metric.count)
  history.update(frame, { ...defaults, maxHz: 32000, bars: 200 }, false)
  expect(history.data[180]).toBeGreaterThan(0)
  expect(history.data[199]).toBe(0)
})

test('the live row drops without peak markers while history advances at the selected speed', () => {
  const history = new History()
  const frame = new Float32Array(Metric.count)
  frame[Metric.minHz] = defaults.minHz
  frame[Metric.maxHz] = defaults.maxHz
  frame[Metric.spectrum] = 1
  history.update(frame, defaults, true)
  const height = history.data[0]
  frame[Metric.spectrum] = 0
  frame[Metric.time] = 0.06
  history.update(frame, defaults, true)
  expect(history.data.slice(0, columns).every(value => !value)).toBe(true)
  expect(history.data[columns]).toBe(height)
  expect(history.phase).toBeCloseTo(0.2)
  frame[Metric.time] = 0.11
  history.update(frame, { ...defaults, historySpeed: 200 }, true)
  expect(history.data[3 * columns]).toBe(height)
  frame[Metric.time] = 2
  history.update(frame, defaults, true)
  expect(history.data.every(value => value === 0)).toBe(true)
})

test('the spectrum reuses one texture for every count from 2 to 200 bars', () => {
  const history = new History()
  const frame = new Float32Array(Metric.count)
  frame[Metric.minHz] = defaults.minHz
  frame[Metric.maxHz] = defaults.maxHz
  const texture = history.data
  frame[Metric.spectrum] = 1
  frame[Metric.spectrum + columns - 1] = 0.5
  for (let bars = 2; bars <= 200; bars++) {
    history.update(frame, { ...defaults, bars }, true)
    expect(history.data).toBe(texture)
    expect(texture[0]).toBe(segments)
    expect(texture[bars - 1]).toBe(17)
    expect(texture.filter(Boolean)).toHaveLength(2)
  }
  frame[Metric.spectrum + 198] = 0.25
  history.update(frame, { ...defaults, bars: 200 }, true)
  expect(texture[198]).toBe(9)
  expect(texture[199]).toBe(17)
})
