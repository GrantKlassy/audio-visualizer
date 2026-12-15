import { expect, test } from 'vitest'
import { FramePacing } from '../src/graphics/performance'

test('adapt to sustained misses, then require longer stability before recovery', () => {
  const pacing = new FramePacing()
  const initial = pacing.budget
  for (let i = 0; i < 144; i++) pacing.frame(1000 / 144)
  expect(pacing.mean).toBeCloseTo(1000 / 144)
  expect(pacing.deviation).toBeLessThan(0.01)
  for (let i = 0; i < 60; i++) pacing.frame(16.7)
  expect(pacing.budget).toBe(initial)
  for (let i = 0; i < 60; i++) pacing.frame(16.7)
  expect(pacing.budget.pixels).toBeLessThan(initial.pixels)
  for (let i = 0; i < 2000; i++) pacing.frame(1000 / 144)
  expect(pacing.budget).toBe(initial)
})

test('mobile automatically scales down and recovers within a smaller budget', () => {
  const pacing = new FramePacing(true)
  const mobile = pacing.budget
  expect(mobile.pixels).toBeLessThan(new FramePacing().budget.pixels)
  for (let i = 0; i < 90; i++) pacing.frame(30)
  expect(pacing.budget.pixels).toBeLessThan(mobile.pixels)
  for (let i = 0; i < 900; i++) pacing.frame(1000 / 60)
  expect(pacing.budget).toBe(mobile)
})
