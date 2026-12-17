import { expect, test } from 'vitest'
import { Metric as M } from '../src/audio/metrics'
import { View } from '../src/graphics/view'
import { createCamera } from '../src/presets/afterglow/camera'
import { Wake, width } from '../src/presets/afterglow/history'
import { Impact } from '../src/presets/afterglow/impact'
import { defaults } from '../src/presets/afterglow/settings'
import { score } from '../src/presets/afterglow/score'

function input() {
  return { live: true, clock: 1, features: new Float32Array(M.count), rate: 48000 }
}

test('an impulse reaches the live edge immediately and travels on the audio clock', () => {
  const wake = new Wake()
  const audio = input()
  audio.features[M.amplitude] = audio.features[M.volume] = 1
  audio.features[M.wave] = -1
  audio.features[M.transient] = 1
  wake.update(audio, 1)
  expect(wake.impact).toBe(1)
  expect(wake.data[6]).toBe(255)
  expect(wake.data[8]).toBe(0)
  expect(wake.sustained).toBe(0)
  audio.features.fill(0)
  audio.clock += 0.052
  wake.update(audio, 1)
  expect(wake.phase).toBeCloseTo(0.04)
  expect(wake.data[width * 4 + 6]).toBe(255)
  expect(wake.data[width * 4 + 8]).toBe(0)
  expect(wake.data[8]).toBe(127)
  audio.clock += 0.125
  wake.update(audio, 1)
  expect(wake.data[3 * width * 4 + 6]).toBe(255)
  expect(wake.impact).toBeLessThan(0.2)
})

test('history resets across interruptions, clock restarts, and stop', () => {
  const wake = new Wake(), empty = new Wake()
  const audio = input()
  for (const interruption of ['gap', 'restart', 'stop']) {
    audio.features[M.punch] = 1
    wake.update(audio, 1)
    expect(wake.kick).toBe(1)
    audio.features.fill(0)
    if (interruption === 'stop') audio.live = false
    else audio.clock += interruption === 'gap' ? 0.7 : -1
    wake.update(audio, 1)
    expect(wake.data).toEqual(empty.data)
    expect(wake.kick).toBe(0)
  }
  expect(wake.update(audio, 1)).toBe(false)
})

test('frequency envelopes are independent and sustained energy follows a buildup over seconds', () => {
  const audio = input(), wake = new Wake()
  audio.features[M.amplitude] = audio.features[M.volume] = 1
  audio.features[M.treble] = audio.features[M.sub] = 1
  wake.update(audio, 1)
  audio.clock += 0.01
  wake.update(audio, 1)
  expect(wake.data[5]).toBeGreaterThan(wake.data[0])
  expect(wake.sustained).toBeLessThan(0.01)
  for (let i = 0; i < 400; i++) {
    audio.clock += 0.02
    wake.update(audio, 1)
  }
  expect(wake.sustained).toBeCloseTo(1 - Math.exp(-2), 2)
  audio.features.fill(0)
  audio.clock += 0.12
  wake.update(audio, 1)
  expect(wake.data[0]).toBeGreaterThan(wake.data[5])
  expect(wake.sustained).toBeGreaterThan(0.8)
})

test('the camera enters the throat, respects manual control and stops for reduced motion', () => {
  const path = createCamera(), view = new View()
  path.resize(390, 844)
  const s = score(), wake = new Wake()
  let nearest = Infinity
  for (let i = 0; i < 3600; i++) {
    s.advance(1 / 60, wake, false, false)
    path.update(1 / 60, view, s.time.value, 0, 1, false)
    nearest = Math.min(nearest, path.camera.position.z)
  }
  expect(nearest).toBeLessThan(0)
  expect(s.petals.value).toBe(7)
  view.orbit(0.3, 0)
  path.update(0.05, view, 30, 0, 1, true)
  expect(Math.abs(path.camera.position.x)).toBeGreaterThan(1)
  const time = s.time.value
  s.advance(0.05, wake, true, true)
  expect(s.time.value).toBe(time)
  view.reset()
  expect(path.update(0.05, view, 30, 0, 1, true)).toBe(0)
  expect(path.camera.position.x).toBe(0)
  expect(path.camera.position.z).toBeGreaterThan(8)
})

test('a skipped snapshot still produces one full stroke, recoil and traveling wave per kick', () => {
  const hit = new Impact(), frame = input()
  frame.features[M.bassTime] = 0.95
  frame.features[M.bassStrength] = 1
  hit.update(0.05, frame, defaults, false, false)
  expect(hit.displacement).toBe(1)
  expect(hit.shake).toBe(-1)
  expect(hit.wave).toBe(1)
  frame.clock += 0.08
  hit.update(0.08, frame, defaults, false, false)
  expect(hit.displacement).toBeLessThan(-0.15)
  expect(Math.abs(hit.shake)).toBeLessThan(0.25)
  for (let i = 0; i < 4; i++) {
    frame.clock += 0.06
    hit.update(0.06, frame, defaults, false, false)
  }
  expect(hit.displacement).toBe(0)
  expect(hit.wave).toBeGreaterThan(0)
  expect(hit.shake).toBe(0)
  frame.features[M.bassTime] = frame.clock
  hit.update(0, frame, defaults, false, false)
  expect(hit.shake).toBe(1)
  frame.live = false
  hit.update(0.01, frame, defaults, false, false)
  expect(hit.displacement).toBe(0)
  expect(hit.wave).toBe(0)
})

test('preview, punch, decay, shake, shockwave and reduced motion work independently', () => {
  const hit = new Impact(), frame = { ...input(), live: false }
  const slow = { ...defaults, decay: 400, shake: 0, shockwave: 0 }
  hit.update(0.01, frame, slow, true, false)
  expect(hit.displacement).toBe(1)
  expect(Math.abs(hit.shake)).toBe(0)
  expect(hit.wave).toBe(0)
  hit.update(0.08, frame, slow, false, false)
  expect(hit.displacement).toBeGreaterThan(0.1)
  hit.update(0.01, frame, { ...defaults, punch: 0 }, true, false)
  expect(hit.displacement).toBe(0)
  expect(Math.abs(hit.shake)).toBe(0)
  hit.update(0.01, frame, defaults, true, true)
  expect(hit.displacement).toBeLessThan(0.2)
  expect(hit.shake).toBe(0)
  expect(hit.wave).toBeLessThan(0.2)
})

test('a locked palette stays fixed across multiple automatic transitions', () => {
  const s = score(), wake = new Wake(), settings = { ...defaults, palette: 0 }
  s.advance(0, wake, false, false, settings)
  const colors = s.colors.map(ink => ink.value.clone())
  for (let i = 0; i < 1200; i++) s.advance(0.06, wake, false, false, settings)
  expect(s.colors.map(ink => ink.value)).toEqual(colors)
})
