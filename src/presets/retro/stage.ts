import {
  Color, DoubleSide, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Scene, Vector3,
} from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { AudioFrame } from '../../audio/metrics'
import { CameraRig } from '../../graphics/camera'
import type { View } from '../../graphics/view'
import { Motion } from './motion'
import type { RetroSettings } from './settings'

export type Palette = readonly [string, number, number, number, number]
function inks(palettes: readonly Palette[]) {
  const colors = palettes.map(row => row.slice(1).map(rgb => {
    const n = Number(rgb)
    return new Color((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255)
  }))
  const ramps = colors[0].map(() => uniform(new Vector3()))
  let cursor = 0
  return {
    ramps,
    update(step: number, settings: RetroSettings) {
      cursor = (cursor + step * settings.cycle / 1700) % colors.length
      const index = settings.palette < 0 ? Math.floor(cursor) : settings.palette
      const a = colors[index], b = colors[(index + 1) % colors.length]
      const t = settings.palette < 0 ? Math.max(0, (cursor - index - 0.64) / 0.36) : 0
      const mix = t * t * (3 - 2 * t)
      for (let i = 0; i < ramps.length; i++) {
        ramps[i].value.set(a[i].r + (b[i].r - a[i].r) * mix, a[i].g + (b[i].g - a[i].g) * mix,
          a[i].b + (b[i].b - a[i].b) * mix)
      }
    },
  }
}

export function sheet(w: number, h: number) {
  const plane = new PlaneGeometry(1, 1, w, h)
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.getAttribute('position'))
  const material = new MeshBasicNodeMaterial()
  material.side = DoubleSide
  material.forceSinglePass = true
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

export function stage(palettes: readonly Palette[], distance: number, tilt = 0, yaw = 0, focusY = 0) {
  const rig = new CameraRig()
  const { camera } = rig
  const scene = new Scene()
  scene.background = new Color(0, 0, 0.009)
  camera.rotation.set(-tilt, yaw, 0, 'YXZ')
  rig.focus.y = focusY
  rig.home.copy(camera.quaternion)
  const ink = inks(palettes)
  const motion = new Motion()
  let frozen = false, previous: RetroSettings | undefined
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    scene, camera, ink, motion, preference,
    resize(width: number, height: number) {
      frozen = false
      rig.resize(width, height)
      rig.distance = distance / Math.min(1, camera.aspect ** 0.8)
    },
    update(dt: number, audio: AudioFrame, view: Readonly<View>, display: RetroSettings, preview: boolean) {
      const idle = preference.matches && !audio.live && !preview && motion.age > 2 &&
        !view.exploring && rig.settled(view)
      if (idle && frozen && previous === display) return false
      previous = display
      frozen = idle
      rig.apply(dt, view, preference.matches)
      motion.update(dt, audio, display, preview, preference.matches)
      ink.update(motion.flow, display)
      return true
    },
  }
}
