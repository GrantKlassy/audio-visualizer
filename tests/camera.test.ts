import { expect, test } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { CameraRig } from '../src/graphics/camera'
import { View } from '../src/graphics/view'
import { createCamera } from '../src/presets/afterglow/camera'

test('full local turns cross both poles, keep an inverted horizon and return to the start', () => {
  for (const vertical of [true, false]) {
    const view = new View(), rig = new CameraRig()
    const { camera } = rig
    for (let i = 1; i <= 120; i++) {
      view.orbit(vertical ? 0 : 1 / 90, vertical ? 1 / 90 : 0)
      rig.apply(1 / 120, view, true)
      const phase = Math.PI * i / 60
      expect(camera.position.z).toBeCloseTo(10 * Math.cos(phase))
      expect(vertical ? camera.position.y : -camera.position.x).toBeCloseTo(10 * Math.sin(phase))
      if (vertical && i === 60) expect(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y).toBeCloseTo(-1)
    }
  }
})

test('screen pan moves a 3D pivot and zoom follows the pointer without changing orientation', () => {
  const view = new View()
  view.aspect = 2
  view.scale(2, 0.5, 0.5)
  expect(view.offset.toArray()).toEqual([0.25, -0.125, 0])
  view.scale(0.5, 0.5, 0.5)
  expect(view.exploring).toBe(false)
  view.orbit(1 / 3, 0)
  const before = view.rotation.clone()
  view.pan(0.4, -0.2)
  expect(view.rotation.equals(before)).toBe(true)
  expect(view.offset.z).toBeCloseTo(-0.8)
  const pivot = view.offset.clone()
  view.orbit(0, 1 / 3)
  expect(view.offset.equals(pivot)).toBe(true)
  view.reset()
  expect(view.exploring).toBe(false)
})

test('damped extreme dollies stay inside the frustum and converge across refresh rates', () => {
  const view = new View(), rig = new CameraRig()
  for (const zoom of [1000, 0.001]) {
    view.scale(zoom / view.zoom)
    for (let i = 0; i < 160; i++) rig.apply(1 / 120, view, false)
    const { near, far, position } = rig.camera
    expect(near).toBeLessThan(position.z)
    expect(far).toBeGreaterThan(position.z + 10)
    expect(position.z).toBeCloseTo(10 / zoom)
    expect(rig.settled(view)).toBe(true)
  }
})

test('manual takeover freezes the flight path and only an opted-in idle camera resumes', () => {
  const view = new View(), path = createCamera()
  path.resize(1280, 720)
  path.update(1, view, 15, 0.6, 1, false)
  view.orbit(0.14, 0.28)
  for (let i = 0; i < 100; i++) path.update(1 / 60, view, 24, 1, 1, false)
  const pose = path.camera.position.clone()
  view.advance(10)
  path.update(0.1, view, 48, 0, 1, false)
  expect(path.camera.position).toEqual(pose)
  view.options = { ...view.options, resume: true }
  view.dragging = true
  view.advance(7)
  expect(view.exploring).toBe(true)
  view.dragging = false
  view.advance(5)
  view.advance(0.1)
  expect(view.exploring).toBe(true)
  expect(view.returning).toBe(true)
  view.advance(1.5)
  expect(view.exploring).toBe(false)
})

test('damping covers the same distance at different display rates', () => {
  const target = new View()
  target.orbit(0.11, -0.17)
  target.scale(8)
  target.pan(0.4, -0.2)
  function sample(fps: number) {
    const rig = new CameraRig()
    for (let i = 0; i < fps / 10; i++) rig.apply(1 / fps, target, false)
    return rig.camera
  }
  const a = sample(60), b = sample(120)
  expect(a.position.distanceTo(b.position)).toBeLessThan(0.00001)
  expect(a.quaternion.angleTo(b.quaternion)).toBeLessThan(0.00001)
})
