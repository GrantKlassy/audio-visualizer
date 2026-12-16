import { useEffect, useState, useSyncExternalStore } from 'react'
import { AudioEngine } from '../audio/engine'
import { analysisDefaults, type AnalysisSettings } from '../audio/settings'

export interface AnalysisControls {
  settings: AnalysisSettings
  configure: (change: Partial<AnalysisSettings>) => void
  rate: number
}

export function useAudio() {
  const [engine] = useState(() => new AudioEngine())
  const [settings, setSettings] = useState(analysisDefaults)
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
      engine.configure(next)
    },
  }
  const { input, sample, start, stop } = engine
  return { input, sample, start, stop, status, analysis }
}
