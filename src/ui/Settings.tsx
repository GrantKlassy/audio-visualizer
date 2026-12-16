import { envelope } from '../audio/settings'
import { Slider } from './Slider'
import type { AnalysisControls } from './useAudio'
import type { Visualization } from './visualizations'

interface SettingsProps {
  open: boolean
  current: Visualization
  analysis: AnalysisControls
  toggleStats: () => void
}

export function Controls({ open, current, analysis, toggleStats }: SettingsProps) {
  const { settings, configure } = analysis
  return <section className="panel" id="settings" aria-label="Settings" hidden={!open}>
    {current.controls}
    <details>
      <summary>Audio response</summary>
      <Slider name="Attack" value={settings.attackMs} min={1} max={50} unit=" ms"
        change={attackMs => configure({ attackMs })} />
      <Slider name="Release" value={settings.releaseMs} min={1} max={400} unit=" ms"
        change={releaseMs => configure({ releaseMs })} />
    </details>
    <div className="actions">
      <button onClick={() => configure({ ...envelope, ...current.reset() })}>Reset defaults</button>
      {import.meta.env.DEV && <button onClick={toggleStats}>Diagnostics <kbd>D</kbd></button>}
    </div>
  </section>
}
