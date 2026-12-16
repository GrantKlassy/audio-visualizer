import { analysisDefaults } from '../audio/settings'
import { Slider } from './Slider'
import type { AnalysisControls } from './useAudio'
import type { useVisualizations } from './visualizations'

interface SettingsProps {
  open: boolean
  visuals: ReturnType<typeof useVisualizations>
  analysis: AnalysisControls
}

export function Controls({ open, visuals, analysis }: SettingsProps) {
  const { modes, current, select } = visuals
  const { settings, configure } = analysis
  return <section className="panel" id="settings" aria-label="Settings" hidden={!open}>
    <label className="mode">Visualization
      <select value={current.id} onChange={event => select(event.target.value)}>
        {modes.map(mode => <option key={mode.id} value={mode.id}>{mode.name}</option>)}
      </select>
    </label>
    <h2>Response</h2>
    <Slider name="Attack" value={settings.attackMs} min={1} max={50} unit=" ms"
      change={attackMs => configure({ attackMs })} />
    <Slider name="Release" value={settings.releaseMs} min={1} max={400} unit=" ms"
      change={releaseMs => configure({ releaseMs })} />
    {current.controls}
    <button onClick={() => { current.reset(); configure(analysisDefaults) }}>Reset defaults</button>
  </section>
}
