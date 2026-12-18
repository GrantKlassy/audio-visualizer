import { useState, type ReactNode } from 'react'
import type { AnalysisSettings } from '../audio/settings'
import type { AnalysisControls } from './useAudio'
import type { PresetFactory } from '../graphics/preset'
import { useSpectrum } from '../presets/spectrum/mode'
import { useDepthCharge, useParallax, useSupercoil, useUndertow } from '../presets/retro/mode'
import { useAfterglow } from '../presets/afterglow/mode'

export interface Visualization {
  id: string
  name: string
  description: string
  create: PresetFactory
  controls: ReactNode
  overlay?: ReactNode
  reset: () => Partial<AnalysisSettings>
  preview?: () => void
}

export function useVisualizations(analysis: AnalysisControls) {
  // One scene per entry. The first scene is the default, and the picker,
  // URL and keyboard shortcuts all use the same order and stable IDs.
  const modes = [useSpectrum(analysis), useAfterglow(), useUndertow(), useDepthCharge(), useParallax(), useSupercoil()]
  const [selected, select] = useState(() => new URLSearchParams(location.search).get('visualization'))
  const index = Math.max(0, modes.findIndex(mode => mode.id === selected))
  const current = modes[index]
  function step(direction: number) {
    select(modes[(index + direction + modes.length) % modes.length].id)
  }
  return { modes, current, select, step }
}
