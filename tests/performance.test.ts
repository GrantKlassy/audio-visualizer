import { expect, test } from 'vitest'
import { FramePacing } from '../src/graphics/performance'

test('sustained severe stalls cut history work early but isolated slow frames do not', () => {
  const pacing = new FramePacing()
  const initial = pacing.budget
  for (let i = 0; i < 5; i++) pacing.frame(50)
  pacing.frame(16)
  for (let i = 0; i < 5; i++) pacing.frame(50)
  expect(pacing.budget).toBe(initial)
  expect(pacing.frame(50)).toBe(true)
  expect(pacing.budget.instances).toBeLessThan(initial.instances)
})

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
  expect(pacing.budget.instances).toBeLessThan(initial.instances)
  for (let i = 0; i < 2000; i++) pacing.frame(1000 / 144)
  expect(pacing.budget).toBe(initial)
})

test('mobile automatically scales down and recovers within a smaller budget', () => {
  const pacing = new FramePacing(true)
  const mobile = pacing.budget
  expect(mobile.pixels).toBeLessThan(new FramePacing().budget.pixels)
  for (let i = 0; i < 90; i++) pacing.frame(30)
  expect(pacing.budget.pixels).toBeLessThan(mobile.pixels)
  expect(pacing.budget.instances).toBeLessThan(mobile.instances)
  expect(pacing.budget.instances).toBeGreaterThanOrEqual(200)
  for (let i = 0; i < 900; i++) pacing.frame(1000 / 60)
  expect(pacing.budget).toBe(mobile)
})

test('only severe sustained pressure drops below the normal pixel floor', () => {
  const pacing = new FramePacing(true)
  for (let i = 0; i < 260; i++) pacing.frame(25)
  expect(pacing.budget.pixels).toBe(950_000)
  for (let i = 0; i < 6; i++) pacing.frame(50)
  expect(pacing.budget.pixels).toBeLessThan(950_000)
  for (let i = 0; i < 1500; i++) pacing.frame(1000 / 60)
  expect(pacing.budget).toBe(new FramePacing(true).budget)
})
