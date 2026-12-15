import type { Camera, Scene } from 'three/webgpu'
import { frequencies } from '../audio/metrics'
import type { View } from './view'

export const defaults = {
  ...frequencies,
  bars: 96,
  sensitivity: 125,
  bassPunch: 100,
  barGap: 14,
  historySpeed: 100,
}

export type DisplaySettings = typeof defaults

export interface Preset {
  scene: Scene
  camera: Camera
  resize(width: number, height: number, instances: number): void
  // Return false when the previous image can stay on screen.
  update(dt: number, features: Float32Array, display: DisplaySettings, view: View, live: boolean): boolean
  dispose(): void
}
