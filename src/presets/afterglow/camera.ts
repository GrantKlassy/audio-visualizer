import { PerspectiveCamera } from 'three/webgpu'
import type { Impact } from './impact'
import type { View } from '../../graphics/view'

export function createCamera() {
  const camera = new PerspectiveCamera(53, 1, 0.04, 100)
  let yaw = 0, tilt = 0, zoom = 1, x = 0, y = 0
  let travel = 0
  return {
    camera,
    resize(width: number, height: number) {
      camera.aspect = width / height
    },
    update(dt: number, view: Readonly<View>, time: number, energy: number, amount: number, still: boolean, hit?: Impact) {
      const ease = still ? 1 : 1 - Math.exp(-dt * 12)
      yaw += (view.x - yaw) * ease
      tilt += (view.y - tilt) * ease
      zoom += (view.zoom - zoom) * ease
      x += (view.offsetX - x) * ease
      y += (view.offsetY - y) * ease
      travel += ((view.exploring || still ? 0 : amount) - travel) * (still ? 1 : 1 - Math.exp(-dt * 1.25))

      // The path straightens as it crosses the mouth. Keep looking ahead
      // through the throat even once the front folds are behind the viewer.
      const pass = Math.sin(time * 0.093 - 1.6 + 0.45 * Math.sin(time * 0.051))
      const dive = travel * Math.max(0, (pass - 0.46) / 0.54) ** 2
      const orbit = travel * (1 - dive) ** 2
      const azimuth = yaw * 1.32 + orbit * (0.54 * Math.sin(time * 0.133) + 0.18 * Math.sin(time * 0.073))
      const elevation = tilt * 0.94 + orbit * 0.33 * Math.sin(time * 0.127)
      const focus = -1.6 - dive * 8
      const distance = (10.1 - dive * 5.2 - travel * (Math.sin(time * 0.31) * 0.74 - energy * 2.25)) / zoom
      const horizontal = distance * Math.cos(elevation)
      camera.position.set(horizontal * Math.sin(azimuth), distance * Math.sin(elevation),
        focus + horizontal * Math.cos(azimuth))
      camera.lookAt(0, 0, focus)
      camera.rotateZ(orbit * 0.15 * Math.sin(time * 0.13))
      camera.translateX(-x * 10)
      camera.translateY(y * 10)
      // A short, alternating kick in camera space, independent of the orbit.
      // The sculpture still strikes when camera shake is turned off.
      if (hit?.shake && !still) {
        const phase = hit.age * 92
        camera.rotateX(0.021 * hit.shake * Math.cos(phase))
        camera.rotateY(0.013 * hit.shake * Math.sin(phase * 1.32))
        camera.rotateZ(0.019 * hit.shake * Math.cos(phase * 0.81))
      }
      camera.fov = 2 * Math.atan((0.49 + dive * 0.3) / Math.min(1, camera.aspect ** 0.76)) * 180 / Math.PI
      camera.updateProjectionMatrix()
      return dive
    },
  }
}
