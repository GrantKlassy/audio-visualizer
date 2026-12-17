import type { Camera, Scene } from 'three/webgpu'
import type { AudioFrame } from '../audio/metrics'
import type { View } from './view'

export type PresetFactory = () => Preset

export interface Preset {
  readonly scene: Scene
  readonly camera: Camera
  // Retro presets draw directly at a reduced short edge. HTML stays native.
  pixelSize?(): number
  readonly automaticCamera?: boolean
  resize(width: number, height: number, instances: number): void
  // Return false when the previous image can stay on screen.
  update(dt: number, audio: AudioFrame, view: Readonly<View>): boolean
  diagnostics?(): string
  dispose(): void
}
