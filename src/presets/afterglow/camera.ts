import { CameraRig } from '../../graphics/camera'
import type { View } from '../../graphics/view'
import type { Impact } from './impact'

export function createCamera() {
  const rig = new CameraRig()
  const { camera } = rig
  let travel = 0, dive = 0
  let initialized = false
  return {
    camera,
    resize(width: number, height: number) {
      rig.resize(width, height)
    },
    update(dt: number, view: Readonly<View>, time: number, energy: number, amount: number, still: boolean, hit?: Impact) {
      const manual = view.exploring || view.dragging
      if (!manual || !initialized || view.returning) {
        const blend = view.returning ? 1 - Math.exp(-dt * 6) : 1
        initialized = true
        travel += ((still ? 0 : amount) - travel) * (still ? 1 : 1 - Math.exp(-dt * 1.25))
        const pass = Math.sin(time * 0.093 - 1.6 + 0.45 * Math.sin(time * 0.051))
        dive += (travel * Math.max(0, (pass - 0.46) / 0.54) ** 2 - dive) * blend
        const orbit = travel * (1 - dive) ** 2
        const azimuth = orbit * (0.54 * Math.sin(time * 0.133) + 0.18 * Math.sin(time * 0.073))
        const elevation = orbit * 0.33 * Math.sin(time * 0.127)
        rig.focus.z = -1.6 - dive * 8
        const distance = 10.1 - dive * 5.2 - travel * (Math.sin(time * 0.31) * 0.74 - energy * 2.25)
        rig.distance += (distance - rig.distance) * blend
        camera.rotation.set(-elevation, azimuth, orbit * 0.15 * Math.sin(time * 0.13), 'YXZ')
        rig.home.slerp(camera.quaternion, blend)
      }
      camera.fov = 2 * Math.atan((0.49 + dive * 0.3) / Math.min(1, camera.aspect ** 0.76)) * 180 / Math.PI
      rig.apply(dt, view, still)
      if (hit?.shake && !still && !manual) {
        const phase = hit.age * 92
        camera.rotateX(0.021 * hit.shake * Math.cos(phase))
        camera.rotateY(0.013 * hit.shake * Math.sin(phase * 1.32))
        camera.rotateZ(0.019 * hit.shake * Math.cos(phase * 0.81))
      }
      return dive
    },
  }
}
