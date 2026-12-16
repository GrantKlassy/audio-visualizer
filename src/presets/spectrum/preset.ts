import { DataTexture, RedFormat, Scene } from 'three/webgpu'
import { columns } from '../../audio/metrics'
import type { Preset } from '../../graphics/preset'
import { createCamera } from './camera'
import { History, rows } from './history'
import type { SpectrumSettings } from './settings'
import { floorGrid, scalar, towers } from './shaders'

export function createSpectrum(settings: () => SpectrumSettings): Preset {
  const scene = new Scene()
  const orbit = createCamera()
  const history = new History()
  const data = new DataTexture(history.data, columns, rows, RedFormat)
  const height = scalar(1), reveal = scalar(0), phase = scalar(1)
  const count = scalar(1), gap = scalar(0), spacing = scalar(1)
  const bars = towers(data, height, reveal, phase, count, gap, spacing)
  const floor = floorGrid(height, reveal)
  scene.add(bars, floor)
  let budget = columns * rows
  let resized = true

  return {
    scene,
    camera: orbit.camera,
    resize(width, pixelsHigh, instances) {
      resized = true
      orbit.resize(width, pixelsHigh)
      budget = instances
    },
    update(dt, audio, view) {
      const display = settings()
      const changed = history.update(audio.features, display, audio.live)
      if (!changed && !resized && orbit.settled(view) && gap.value === display.barGap / 100) return false
      resized = false
      if (changed) data.needsUpdate = true
      count.value = display.bars
      gap.value = display.barGap / 100
      phase.value = history.phase
      orbit.update(dt, view)
      const open = orbit.reveal
      reveal.value = open
      height.value = orbit.height
      // Always draw the full live row. Spend the remaining vertex budget
      // on complete history rows so the cost stays bounded at 200 bars.
      const visibleRows = Math.min(rows, Math.floor(budget / display.bars))
      spacing.value = Math.min(3, Math.max(1, 24 / visibleRows))
      bars.geometry.instanceCount = display.bars * (1 + Math.floor((visibleRows - 1) * open))
      floor.visible = open > 0
      return true
    },
    dispose() {
      data.dispose()
      for (const part of [bars, floor]) {
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
