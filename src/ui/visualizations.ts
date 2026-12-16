import { useState, type ReactNode } from 'react'
import type { AnalysisControls } from './useAudio'
import type { PresetFactory } from '../graphics/preset'
import { useSpectrumModes } from '../presets/spectrum/modes'

export interface Visualization {
  id: string
  name: string
  description: string
  create: PresetFactory
  controls: ReactNode
  overlay?: ReactNode
  reset: () => void
}

export function useVisualizations(analysis: AnalysisControls) {
  const [selected, select] = useState('spectrum')
  // Register modes here. Each supplies its own controls, overlay and stable
  // scene factory. Changing the selection never reconfigures audio.
  const modes: Visualization[] = [
    ...useSpectrumModes(analysis, selected, select),
  ]
  const current = modes.find(mode => mode.id === selected)!
  return { modes, current, select }
}
