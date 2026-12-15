import { expect, test } from 'vitest'
import { columns, Metric } from '../src/audio/metrics'
import { History, segments } from '../src/graphics/history'
import { View } from '../src/graphics/view'

test('sharing clears the idle display and a kick rises before spectral energy arrives', () => {
  const history = new History()
  const frame = new Float32Array(Metric.count)
  const idle = history.data.slice()
  history.update(frame, 1, true)
  expect(history.data.every(value => value === 0)).toBe(true)
  frame[Metric.time] = 0.008
  frame[Metric.punch] = 1
  history.update(frame, 1, true)
  expect(history.data[5 * 4]).toBeGreaterThan(segments * 0.9)
  expect(history.data[41 * 4]).toBe(0)
  history.update(frame, 1, false)
  expect(history.data).toEqual(idle)
})

test('each 50 ms row holds past levels while the front responds immediately', () => {
  const history = new History()
  const frame = new Float32Array(Metric.count)
  const stride = 4 * columns
  frame[Metric.spectrum] = 1
  history.update(frame, 1, true)
  const height = history.data[0]
  frame[Metric.spectrum] = 0
  frame[Metric.time] = 0.06
  history.update(frame, 1, true)
  expect(history.data[0]).toBe(0)
  expect(history.data[1]).toBe(height)
  expect(history.data[stride]).toBe(height)
  expect(history.phase).toBeCloseTo(0.2)
  frame[Metric.time] = 0.16
  history.update(frame, 1, true)
  expect(history.data[1]).toBeLessThan(height)
  expect(history.data[3 * stride]).toBe(height)
  frame[Metric.time] = 2
  history.update(frame, 1, true)
  expect(history.data.every(value => value === 0)).toBe(true)
})

test('zoom follows the pointer, stays bounded, and resets without lingering pan', () => {
  const view = new View()
  view.scale(2, 0.5, 0.5)
  expect(view.x).toBeLessThan(0)
  view.scale(0.5, 0.5, 0.5)
  expect(view).toEqual(new View())
  view.scale(100)
  view.pan(100, -100)
  expect(view).toMatchObject({ x: 1, y: -1, zoom: 4 })
  view.scale(0.001)
  expect(view.zoom).toBeCloseTo(0.55)
  view.reset()
  expect(view).toEqual(new View())
})
