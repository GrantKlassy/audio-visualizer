import { Color, Vector3 } from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { Wake } from './history'
import type { Impact } from './impact'
import { defaults, type Settings } from './settings'

// Display-referred inks, ordered from shadow through reflected light to
// the filament and the contrasting light from the far side of the throat.
export const paletteNames = ['Electric iris', 'Solar flare', 'Acid tide', 'Crimson violet', 'Ultraviolet']
const palettes = [
  [0x2b00a4, 0x004bff, 0x24ffed, 0xff0063, 0xffb401],
  [0x37048a, 0xe3097e, 0xffba32, 0x6624ff, 0x33ffed],
  [0x013156, 0x00c581, 0xeaff24, 0x1056ff, 0xff41df],
  [0x4d0224, 0xef1332, 0xfdda71, 0x6408ff, 0x10bdff],
  [0x150668, 0x7522ff, 0xff65fe, 0x00c6c9, 0xadff2e],
]

const inks = palettes.map(palette => palette.map(rgb => new Color().setRGB(
  (rgb >> 16) / 255, (rgb >> 8 & 255) / 255, (rgb & 255) / 255,
).getHSL({ h: 0, s: 0, l: 0 })))

export function score() {
  const ink = new Color()
  const colors = palettes[0].map(() => uniform(new Vector3()))
  const open = uniform(0), time = uniform(0), phase = uniform(0), dive = uniform(0)
  const beat = uniform(0), kick = uniform(0), flux = uniform(0), energy = uniform(0), sustained = uniform(0)
  const shock = uniform(0), waveAge = uniform(0), weight = uniform(1), waveform = uniform(1), glow = uniform(1)
  const petals = uniform(5), next = uniform(7), blend = uniform(0), twist = uniform(0)
  let scene = 0, palette = 0
  // Fixed seed for reproducible performances. Change one harmonic at a
  // time so even a large change of silhouette has no visible seam.
  let seed = 13
  function random() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  return {
    open, time, phase, dive, beat, kick, flux, energy, sustained, petals, next, blend, twist, colors,
    shock, waveAge, weight, waveform, glow,
    advance(dt: number, wake: Wake, still: boolean, live: boolean, settings: Settings = defaults, hit?: Impact) {
      phase.value = wake.phase
      beat.value = wake.impact * (still ? 0.4 : 1)
      kick.value = hit?.displacement ?? 0
      shock.value = hit?.wave ?? 0
      waveAge.value = Math.min(hit?.age ?? 1, 1)
      weight.value = settings.weight / 100
      waveform.value = settings.waveform / 100
      glow.value = settings.glow / 100
      flux.value = wake.flux
      energy.value = wake.energy
      sustained.value = wake.sustained
      const speed = live ? 0.39 + 0.93 * wake.sustained + 0.18 * wake.flux : 0.87
      const step = still ? 0 : dt * speed * settings.speed / 100
      time.value += step
      scene += step / 35
      if (scene >= 1) {
        scene--
        petals.value = next.value
        next.value = 3 + (petals.value - 3 + 1 + Math.floor(random() * 5)) % 6
      }
      blend.value = 0.5 - 0.5 * Math.cos(scene * Math.PI)
      open.value = (1 - Math.cos(time.value * 0.039)) * 0.5
      twist.value = (3.8 + 3.2 * Math.cos(time.value * 0.047) + 1.9 * Math.sin(time.value * 0.113)) * settings.twist / 100
      palette = (palette + step / 24) % palettes.length
      const index = settings.palette < 0 ? Math.floor(palette) : settings.palette
      const k = settings.palette >= 0 ? 0 : Math.max(0, (palette - index - 0.42) / 0.58)
      const a = inks[index], b = inks[(index + 1) % inks.length]
      const mix = k * k * (3 - 2 * k)
      for (let i = 0; i < colors.length; i++) {
        const start = a[i], end = b[i]
        const delta = end.h - start.h
        ink.setHSL(start.h + (delta - Math.round(delta)) * mix,
          start.s + (end.s - start.s) * mix, start.l + (end.l - start.l) * mix)
        colors[i].value.set(ink.r, ink.g, ink.b)
      }
    },
  }
}

export type Score = ReturnType<typeof score>
