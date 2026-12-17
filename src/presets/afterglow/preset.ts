import { Color, DataTexture, LinearFilter, PlaneGeometry, Scene } from 'three/webgpu'
import type { Preset } from '../../graphics/preset'
import { createCamera } from './camera'
import { Wake, rows, width } from './history'
import { Impact } from './impact'
import type { Settings } from './settings'
import { score } from './score'
import { filament, lights, streamers, veil } from './shaders'

export function createAfterglow(settings: () => Settings, preview = () => false): Preset {
  const scene = new Scene()
  scene.background = new Color(0, 0, 0.008)
  const path = createCamera()
  const wake = new Wake()
  const hit = new Impact()
  const data = new DataTexture(wake.data, width, rows)
  data.magFilter = data.minFilter = LinearFilter
  data.needsUpdate = true
  const s = score()
  const rays = streamers(s, data), haze = lights(s, data, true), sparks = lights(s, data, false)
  const sheet = veil(s, data), rim = filament(s, data)
  const grids = [new PlaneGeometry(1, 1, 160, 64), new PlaneGeometry(1, 1, 256, 96), sheet.geometry]
  const parts = [haze, rays, rim, sparks]
  scene.add(sheet, ...parts)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let budget = 6400, quality = 0
  let frozen = false, untilPreview = 0
  let previous: Settings | undefined
  return {
    scene, automaticCamera: true,
    camera: path.camera,
    resize(w, h, instances) {
      budget = instances
      frozen = false
      path.resize(w, h)
    },
    update(dt, audio, view) {
      const display = settings()
      const { sensitivity, travel, detail } = display
      const q = Math.sqrt(budget / 6400) * detail / 100
      if (quality !== q) {
        quality = q
        sheet.geometry = grids[q > 0.75 ? 2 : q > 0.4 ? 1 : 0]
        rays.geometry.instanceCount = Math.round(20 + 76 * q)
        haze.geometry.instanceCount = Math.round(24 + 48 * q)
        sparks.geometry.instanceCount = Math.round(300 + 2700 * q)
        rim.geometry.instanceCount = q > 0.55 ? 4 : 2
        frozen = false
      }
      const still = motion.matches && !display.fullMotion
      let previewKick = preview()
      if (import.meta.env.DEV) {
        const debug = display.debug
        if (previous !== display) {
          sheet.visible = debug?.veil ?? true
          rim.visible = debug?.waveform ?? true
          rays.visible = debug?.strands ?? true
          haze.visible = debug?.glow ?? true
          sparks.visible = debug?.sparks ?? true
        }
        if (debug?.loop && !audio.live) {
          untilPreview -= dt
          if (untilPreview <= 0) {
            previewKick = true
            untilPreview += 60 / debug.tempo
          }
        } else untilPreview = 0
      }
      hit.update(dt, audio, display, previewKick, still)
      const idle = still && !audio.live && !view.exploring && hit.age > 0.6
      if (frozen && idle && display === previous) return false
      previous = display
      frozen = idle
      if (wake.update(audio, sensitivity / 100)) data.needsUpdate = true
      s.advance(dt, wake, still, audio.live, display, hit)
      s.dive.value = path.update(dt, view, s.time.value, wake.sustained, travel / 100, still, hit)
      return true
    },
    diagnostics: import.meta.env.DEV ? () => [
      `Kick age ${hit.age < 1 ? Math.round(hit.age * 1000) + ' ms' : '–'}   Stroke ${hit.displacement.toFixed(2)}   Shake ${hit.shake.toFixed(2)}`,
      `Shockwave ${hit.wave.toFixed(2)}   Dive ${s.dive.value.toFixed(2)}   Intensity ${wake.sustained.toFixed(2)}`,
      `${rays.visible ? rays.geometry.instanceCount : 0} strands   ${sparks.visible ? sparks.geometry.instanceCount : 0} sparks   ${sheet.visible ? sheet.geometry.attributes.position.count : 0} veil vertices`,
    ].join('\n') : undefined,
    dispose() {
      data.dispose()
      for (const grid of grids) grid.dispose()
      sheet.material.dispose()
      for (const part of parts) {
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
