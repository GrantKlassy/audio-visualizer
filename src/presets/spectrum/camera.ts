import { CameraRig } from '../../graphics/camera'
import type { View } from '../../graphics/view'

export const stageWidth = 48
const span = stageWidth / 0.88

export function createCamera() {
  const rig = new CameraRig()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let flatHeight = 0
  return {
    camera: rig.camera,
    height: 0,
    reveal: 0,
    resize(width: number, pixelsHigh: number) {
      rig.resize(width, pixelsHigh, 42)
      flatHeight = span * 0.52 / rig.camera.aspect
      rig.distance = span / rig.camera.aspect / (2 * Math.tan(rig.camera.fov * Math.PI / 360))
    },
    settled(view: Readonly<View>) {
      return this.reveal === Number(view.depth) && rig.settled(view)
    },
    update(dt: number, view: Readonly<View>) {
      const target = Number(view.depth)
      this.reveal += (target - this.reveal) * (1 - Math.exp(-dt * 19))
      if (motion.matches || !target || Math.abs(target - this.reveal) < 0.001) this.reveal = target
      this.height = flatHeight - this.reveal * Math.max(0, flatHeight - 26)
      rig.focus.z = -this.reveal * 9
      rig.apply(dt, view, motion.matches)
    },
  }
}
