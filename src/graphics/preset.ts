import type { Camera, Scene } from 'three/webgpu'
import type { View } from './view'

export interface Preset {
  scene: Scene
  camera: Camera
  resize(width: number, height: number, density: number): void
  // Return false when the previous image can stay on screen.
  update(dt: number, features: Float32Array, sensitivity: number, view: View, live: boolean): boolean
  dispose(): void
}
