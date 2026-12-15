import type { Camera, Scene } from 'three/webgpu'

export interface Preset {
  scene: Scene
  camera: Camera
  resize(width: number, height: number, density: number): void
  update(dt: number, features: Float32Array, sensitivity: number, x: number, y: number): void
  dispose(): void
}
