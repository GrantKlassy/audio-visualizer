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

test('manual quality stays fixed and mobile starts with a smaller budget', () => {
  const pacing = new FramePacing()
  const desktop = pacing.budget
  pacing.configure('Auto', true)
  expect(pacing.budget.pixels).toBeLessThan(desktop.pixels)
  pacing.configure('High', true)
  for (let i = 0; i < 300; i++) pacing.frame(30)
  expect(pacing.budget).toBe(desktop)
})
