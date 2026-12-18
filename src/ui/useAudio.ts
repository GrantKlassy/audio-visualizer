import { useEffect, useState, useSyncExternalStore } from 'react'
import { useStored } from './useStored'
import { frequencies } from '../audio/metrics'
import { AudioEngine } from '../audio/engine'
import { analysisDefaults, type AnalysisSettings } from '../audio/settings'

export interface AnalysisControls {
  settings: AnalysisSettings
  configure: (change: Partial<AnalysisSettings>) => void
  rate: number
}

export function useAudio() {
  const [engine] = useState(() => new AudioEngine())
  const [settings, setSettings] = useStored('analysis', analysisDefaults, {
    attackMs: [1, 50], releaseMs: [1, 400], minHz: [5, 95999], maxHz: [6, 96000],
    kickThreshold: [8, 90], master: [0, 200],
  }, saved => saved.minHz < saved.maxHz, previous =>
    previous.minHz === 10 && previous.maxHz === 20000 ? { ...previous, ...frequencies } : previous)
  useEffect(() => { engine.configure(settings) }, [engine, settings])
  const status = useSyncExternalStore(engine.subscribe, engine.getStatus)

  useEffect(() => {
    const visibility = () => engine.setVisible(!document.hidden)
    visibility()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', engine.stop)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', engine.stop)
      engine.dispose()
    }
  }, [engine])

  const analysis: AnalysisControls = {
    settings,
    rate: engine.rate,
    configure(change) {
      const next = { ...settings, ...change }
      setSettings(next)
    },
  }
  const { input, sample, start, stop } = engine
  return { input, sample, start, stop, status, analysis }
}
