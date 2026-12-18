import { afterEach, expect, test, vi } from 'vitest'
import { DataTexture, Mesh, type Material } from 'three/webgpu'
import { Analysis } from '../src/audio/analysis'
import { Metric as M } from '../src/audio/metrics'
import { View } from '../src/graphics/view'
import { Lattice, side } from '../src/presets/depth-charge/lattice'
import { createDepthCharge } from '../src/presets/depth-charge/preset'
import { createUndertow } from '../src/presets/undertow/preset'
import { createSupercoil } from '../src/presets/supercoil/preset'
import { createParallax } from '../src/presets/parallax/preset'
import { Motion } from '../src/presets/retro/motion'
import { common, depthCharge, parallax, supercoil, undertow } from '../src/presets/retro/settings'
import { restore } from '../src/ui/useStored'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function frame() {
  return { live: true, clock: 1, features: new Float32Array(M.count), rate: 48000 }
}

test.each([0.04, 0.6])('a %f peak kick strikes on the first detected block, before the long FFT', peak => {
  const dsp = new Analysis(48000), motion = new Motion(), audio = frame()
  const block = new Float32Array(128)
  audio.features = dsp.values
  let strikes = 0
  for (let i = 0; i < 200; i++) {
    for (let j = 0; j < block.length; j++) block[j] = peak * Math.sin(2 * Math.PI * 65 * (i * 128 + j) / 48000)
    audio.clock += 128 / 48000
    if (!dsp.process(block, block, audio.clock)) continue
    motion.update(128 / 48000, audio, common, false, false)
    if (motion.strike) {
      strikes++
      expect(dsp.values[M.longFFTs]).toBe(0)
      expect(motion.recoil).toBeGreaterThan(0.5)
    }
  }
  expect(strikes).toBe(1)
  expect(Math.abs(motion.recoil)).toBeLessThan(0.03)
  expect(motion.bands[1]).toBeGreaterThan(0.4)
})

test('separate spectral attacks, snap and recoil decay in audio time and clear on stop', () => {
  const motion = new Motion(), audio = frame()
  const f = audio.features
  f[M.bassTime] = f[M.bassStrength] = f[M.transient] = f[M.treble] = f[M.sub] = 1
  motion.update(0.008, audio, common, false, false)
  expect(motion.strike).toBe(1)
  expect(motion.snap).toBe(1)
  expect(motion.bands[5]).toBeGreaterThan(motion.bands[0])
  for (let i = 0; i < 2; i++) {
    audio.clock += 0.06
    f[M.transient] = 0
    motion.update(0.001, audio, common, false, false)
    expect(motion.strike).toBe(0)
  }
  expect(motion.recoil).toBeLessThan(-0.2)
  audio.live = false
  motion.update(0.01, audio, common, false, false)
  expect(motion.kick).toBe(0)
  expect(motion.bands.every(x => x === 0)).toBe(true)
})

test('the spring field agrees at 30, 60, 120 and 144 Hz and waves reach initially undisturbed points', () => {
  function simulate(fps: number) {
    const field = new Lattice()
    field.strike(32, 32, 2, 4)
    const index = 32 * side + 50
    expect(field.height[index]).toBe(0)
    for (let i = 0; i < fps / 2; i++) field.advance(1 / fps, 100, 100, 100)
    expect(Math.abs(field.height[index])).toBeGreaterThan(0.001)
    return field.height
  }
  const reference = simulate(30)
  for (const fps of [60, 120, 144]) expect(simulate(fps)).toEqual(reference)
})

test('opposing impulses interfere, retain momentum and dissipate even at maximum stiffness', () => {
  const field = new Lattice()
  field.strike(18, 32, 3, 7)
  field.strike(46, 32, -3, 7)
  for (let i = 0; i < 360; i++) {
    field.advance(1 / 60, 200, 100, 200)
    if (i === 9) {
      expect(Math.abs(field.height[32 * side + 32])).toBeLessThan(0.00001)
      expect(Math.max(...field.velocity)).toBeGreaterThan(1)
    }
  }
  expect(field.height.every(x => Math.abs(x) < 0.002)).toBe(true)
})

test('numeric settings reject fractional, unbounded and unknown values', () => {
  expect(restore({ size: 5, count: 60, resume: false },
    { size: 1.5, count: 100000, extra: true, resume: true }, { size: [1, 10], count: [5, 100] }))
    .toEqual({ size: 5, count: 60, resume: true })
})

test('each retro scene reuses and disposes its geometry, material and any feature texture once', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const textures = vi.spyOn(DataTexture.prototype, 'dispose')
  const scenes = [
    createUndertow(() => undertow, () => false),
    createDepthCharge(() => depthCharge, () => true),
    createParallax(() => parallax, () => false),
    createSupercoil(() => supercoil, () => true),
  ]
  for (const preset of scenes) {
    const resources = preset.scene.children.flatMap(mesh => {
      if (!(mesh instanceof Mesh)) throw Error('Missing mesh')
      return [vi.spyOn(mesh.geometry, 'dispose'), vi.spyOn(mesh.material as Material, 'dispose')]
    })
    expect(resources.length).toBeGreaterThan(0)
    const view = new View(), audio = frame()
    for (let i = 0; i < 5; i++) {
      preset.resize(360, 240, 6400)
      audio.clock += 1 / 120
      preset.update(1 / 120, audio, view)
    }
    for (const dispose of resources) expect(dispose).not.toHaveBeenCalled()
    preset.dispose()
    for (const dispose of resources) expect(dispose).toHaveBeenCalledOnce()
  }
  expect(textures).toHaveBeenCalledTimes(2)
})

test('Depth Charge scales water and spray independently without rebuilding the meshes', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const settings = { ...depthCharge, spray: 200 }
  const scene = createDepthCharge(() => settings, () => false)
  const [sea, spray] = scene.scene.children
  if (!(sea instanceof Mesh && spray instanceof Mesh)) throw Error('Missing water or spray')
  const view = new View(), audio = frame()
  scene.resize(720, 480, 6400)
  scene.update(0, audio, view)
  const rows = sea.geometry.instanceCount
  const indices = spray.geometry.drawRange.count
  expect(indices).toBe(spray.geometry.index.count)
  scene.resize(432, 288, 700)
  scene.update(0, audio, view)
  expect(sea.geometry.instanceCount).toBeLessThan(rows)
  expect(spray.geometry.drawRange.count).toBeLessThan(indices)
  settings.spray = 0
  scene.update(0, audio, view)
  expect(spray.visible).toBe(false)
  expect(sea.visible).toBe(true)
  scene.dispose()
})
