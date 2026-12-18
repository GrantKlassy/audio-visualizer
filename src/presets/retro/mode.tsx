import { useCallback, useLayoutEffect, useRef } from 'react'
import type { Preset } from '../../graphics/preset'
import { Slider } from '../../ui/Slider'
import { useStored } from '../../ui/useStored'
import type { Visualization } from '../../ui/visualizations'
import { createDepthCharge, phosphors } from '../depth-charge/preset'
import { createParallax, mirrors } from '../parallax/preset'
import { createUndertow, currents } from '../undertow/preset'
import { createSupercoil, coils } from '../supercoil/preset'
import { depthCharge, parallax, supercoil, undertow, type RetroSettings } from './settings'
import type { Palette } from './stage'

type Dial = [string, number, number, string?]
const response: Record<keyof Omit<RetroSettings, 'palette' | 'resolution'>, Dial> = {
  punch: ['Bass displacement', 0, 200],
  decay: ['Kick decay', 80, 500, ' ms'],
  transients: ['Transient response', 0, 200],
  speed: ['Motion speed', 0, 200],
  cycle: ['Palette speed', 0, 300],
}
const sizes = [192, 240, 288, 384, 480, 576, 720]

function useRetro<T extends RetroSettings>(id: string, name: string, description: string, defaults: T,
  make: (settings: () => T, preview: () => boolean) => Preset, palettes: Palette[],
  group: string, controls: Record<Exclude<keyof T, keyof RetroSettings>, Dial>,
  migrate?: (previous: T) => T): Visualization {
  const limits: Record<string, [number, number]> = { resolution: [192, 720], palette: [-1, palettes.length - 1] }
  const dials: Record<string, Dial> = { ...response, ...controls }
  for (const key in dials) limits[key] = [dials[key][1], dials[key][2]]
  const [settings, change] = useStored<T>(id, defaults, limits, saved => sizes.includes(saved.resolution), migrate)
  const display = useRef(settings)
  const pending = useRef(false)
  useLayoutEffect(() => { display.current = settings }, [settings])
  const create = useCallback(() => make(() => display.current, () => {
    const take = pending.current
    pending.current = false
    return take
  }), [make])
  function slider(key: string) {
    const [label, min, max, unit] = dials[key]
    return <Slider key={key} name={label} min={min} max={max} unit={unit}
      value={Number(settings[key as keyof T])} change={value => change({ ...settings, [key]: value })}/>
  }
  return {
    id, name, description, create,
    reset: () => { change(defaults); return {} },
    preview: () => { pending.current = true },
    controls: <>
      <details open>
        <summary>{group}</summary>
        {Object.keys(controls).map(slider)}
      </details>
      <details>
        <summary>Impact &amp; motion</summary>
        {slider('punch')}{slider('decay')}{slider('transients')}{slider('speed')}
      </details>
      <details>
        <summary>Pixels &amp; color</summary>
        <label className="palette">Internal resolution
          <select value={settings.resolution}
            onChange={e => change({ ...settings, resolution: Number(e.target.value) })}>
            {sizes.map(size => <option key={size} value={size}>{size} px short edge</option>)}
          </select>
        </label>
        <p className="frequency-hint">Zooming out increases detail within the quality limit.</p>
        <label className="palette">Palette
          <select value={settings.palette} onChange={e => change({ ...settings, palette: Number(e.target.value) })}>
            <option value={-1}>Automatic</option>
            {palettes.map(([name], i) => <option key={name} value={i}>{name}</option>)}
          </select>
        </label>
        {slider('cycle')}
      </details>
    </>,
  }
}

export function useUndertow() {
  return useRetro('undertow', 'Undertow', 'Undertow. Twin waveform trails twist into a whirlpool.',
    undertow, createUndertow, currents, 'Current & echoes', {
      persistence: ['Trail persistence', 100, 1950, ' ms'],
      spin: ['Rotation speed', 0, 200], shock: ['Traveling wave', 0, 200],
      vortex: ['Vortex twist', 0, 200], turbulence: ['Turbulence', 0, 200],
      trace: ['Waveform depth', 0, 200], thickness: ['Filament width', 40, 200],
    }, previous => ({
      ...previous,
      resolution: previous.resolution === 240 ? undertow.resolution : previous.resolution,
      cycle: previous.cycle === 100 ? undertow.cycle : previous.cycle,
    }))
}

export function useDepthCharge() {
  return useRetro('depth-charge', 'Depth Charge', 'Depth Charge. Shockwaves split concentric rings of glowing armor.',
    depthCharge, createDepthCharge, phosphors, 'Pressure rings', {
      radius: ['Impact radius', 40, 160], tension: ['Wave speed', 25, 200], damping: ['Wave damping', 25, 200],
      resonance: ['Spring resonance', 0, 200], swell: ['Surface swell', 0, 200],
      sectors: ['Plates per ring', 8, 48, ''], rings: ['Rings', 6, 20, ''],
    }, previous => previous.resolution === 288 ? { ...previous, resolution: depthCharge.resolution } : previous)
}

export function useParallax() {
  return useRetro('parallax', 'Parallax', 'Parallax. Mirrored shutters fold through a kaleidoscopic tunnel.',
    parallax, createParallax, mirrors, 'Mirrors & folds', {
      symmetry: ['Symmetry', 3, 12, ''], layers: ['Layers', 5, 18, ''],
      fold: ['Fold depth', 0, 175], twist: ['Layer twist', 0, 200],
      aperture: ['Aperture', 40, 165], travel: ['Tunnel travel', 0, 200],
      spin: ['Rotation speed', 0, 200], stripes: ['Stripe density', 25, 200],
    })
}

export function useSupercoil() {
  return useRetro('supercoil', 'Supercoil', 'Supercoil. Braided ribbons carry pulses around a trefoil knot.',
    supercoil, createSupercoil, coils, 'Braid & current', {
      strands: ['Strands', 6, 30, ''], weave: ['Weave depth', 0, 180], thickness: ['Cable width', 35, 160],
      spin: ['Rotation speed', 0, 200], current: ['Current speed', 0, 200],
    })
}
