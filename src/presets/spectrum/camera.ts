import { PerspectiveCamera } from 'three/webgpu'
import type { View } from '../../graphics/view'

export const stageWidth = 48
const span = stageWidth / 0.88

function approach(current: number, target: number, ease: number) {
  return Math.abs(target - current) < 0.0001 ? target : current + (target - current) * ease
}

export function createCamera() {
  const camera = new PerspectiveCamera(42, 1, 0.1, 800)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let distance = 0, flatHeight = 0
  let x = 0, y = 0, zoom = 1
  let offsetX = 0, offsetY = 0

  return {
    camera,
    height: 0,
    reveal: 0,
    resize(width: number, pixelsHigh: number) {
      camera.aspect = width / pixelsHigh
      camera.updateProjectionMatrix()
      flatHeight = span * 0.52 / camera.aspect
      distance = span / camera.aspect / (2 * Math.tan(camera.fov * Math.PI / 360))
    },
    settled(view: Readonly<View>) {
      return x === view.x && y === view.y && zoom === view.zoom &&
        offsetX === view.offsetX && offsetY === view.offsetY
    },
    update(dt: number, view: Readonly<View>) {
      const ease = motion.matches ? 1 : 1 - Math.exp(-dt * 17)
      x = approach(x, view.x, ease)
      y = approach(y, view.y, ease)
      zoom = approach(zoom, view.zoom, ease)
      const travel = Math.abs(Math.log(zoom)) * 3.5 + Math.hypot(x, y) * 2.4
      const open = travel < 0.003 ? 0 : Math.min(1, travel)
      this.reveal = open
      this.height = flatHeight - open * Math.max(0, flatHeight - 26)

      const yaw = x * 0.84 - 0.34 * open
      const pitch = open * (0.73 - 0.41 * y)
      const tx = -x * stageWidth * 0.38
      const ty = y * this.height * 0.52
      const radius = distance / zoom
      const horizontal = radius * Math.cos(pitch)
      const tz = Math.max(-open * 9, 0.5 - Math.cos(yaw) * horizontal)
      camera.position.set(tx + Math.sin(yaw) * horizontal, ty + radius * Math.sin(pitch),
        tz + Math.cos(yaw) * horizontal)
      camera.lookAt(tx, ty, tz)
      // Apply screen-plane movement after orbiting to keep the viewing angle.
      offsetX = view.offsetX
      offsetY = view.offsetY
      camera.translateX(-offsetX * span)
      camera.translateY(offsetY * span / camera.aspect)
    },
  }
}
