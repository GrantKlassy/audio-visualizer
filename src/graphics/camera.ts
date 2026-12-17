import { PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'
import type { View } from './view'

// A home pose can be a fixed composition or the current point on a flight
// path. Freeze it on takeover, then work entirely in its local coordinates.
export class CameraRig {
  readonly camera = new PerspectiveCamera()
  readonly home = new Quaternion()
  readonly focus = new Vector3()
  distance = 10
  private readonly rotation = new Quaternion()
  private readonly offset = new Vector3()
  private zoom = 1

  resize(width: number, height: number, fov = 48) {
    this.camera.aspect = width / height
    this.camera.fov = fov
  }

  settled(view: Readonly<View>) {
    return this.rotation.equals(view.rotation) && this.zoom === view.zoom && this.offset.equals(view.offset)
  }

  apply(dt: number, view: Readonly<View>, reduced: boolean) {
    const { camera, rotation, offset, distance } = this
    const ease = reduced || !view.options.damping || !view.exploring ? 1 :
      1 - Math.exp(-dt * 1000 / view.options.damping)
    rotation.slerp(view.rotation, ease)
    offset.lerp(view.offset, ease)
    this.zoom *= (view.zoom / this.zoom) ** ease
    if (rotation.angleTo(view.rotation) < 0.00001 || ease === 1) rotation.copy(view.rotation)
    if (offset.distanceToSquared(view.offset) < 1e-12 || ease === 1) offset.copy(view.offset)
    if (Math.abs(this.zoom / view.zoom - 1) < 0.00001) this.zoom = view.zoom

    const radius = distance / this.zoom
    const span = 2 * distance * Math.tan(camera.fov * Math.PI / 360)
    camera.quaternion.copy(this.home).multiply(rotation)
    camera.position.copy(offset).multiplyScalar(span).applyQuaternion(this.home).add(this.focus)
    camera.translateZ(radius)
    // Keep depth precision while dollying from individual pixels to a
    // distant overview. Panning can carry the pivot well outside the scene.
    camera.near = Math.max(0.00001, radius * 0.0008)
    camera.far = radius + offset.length() * span + distance * 20
    camera.updateProjectionMatrix()
  }
}
