import { analysisDefaults, envelope } from '../audio/settings'
import { Slider } from './Slider'
import type { AnalysisControls } from './useAudio'
import type { GlobalControls } from './useGlobal'
import type { useVisualizations } from './visualizations'

interface SettingsProps {
  open: boolean
  visuals: ReturnType<typeof useVisualizations>
  global: GlobalControls
  analysis: AnalysisControls
  toggleStats: () => void
}

export function Controls({ open, visuals, global, analysis, toggleStats }: SettingsProps) {
  const { current } = visuals
  const { settings, configure } = analysis
  const { change, settings: options } = global
  function resetGlobal(all = false) {
    global.reset()
    if (all) {
      for (const mode of visuals.modes) mode.reset()
      configure(analysisDefaults)
    } else {
      const { kickThreshold, master } = analysisDefaults
      configure({ ...envelope, kickThreshold, master })
    }
  }
  return <section className="panel" id="settings" aria-label="Settings" hidden={!open}>
    <section aria-label="Global settings">
      <h2>Global settings</h2>
      <details>
        <summary>Audio response</summary>
        <Slider name="Master sensitivity" value={settings.master} min={0} max={200}
          change={master => configure({ master })} />
        <Slider name="Attack" value={settings.attackMs} min={1} max={50} unit=" ms"
          change={attackMs => configure({ attackMs })} />
        <Slider name="Release" value={settings.releaseMs} min={1} max={400} unit=" ms"
          change={releaseMs => configure({ releaseMs })} />
        <Slider name="Kick threshold" value={settings.kickThreshold} min={8} max={90}
          change={kickThreshold => configure({ kickThreshold })}/>
      </details>
      <details>
        <summary>Camera</summary>
        <Slider name="Orbit sensitivity" value={options.rotation} min={10} max={250}
          change={rotation => change({ ...options, rotation })} />
        <Slider name="Pan sensitivity" value={options.pan} min={10} max={250}
          change={pan => change({ ...options, pan })} />
        <Slider name="Zoom sensitivity" value={options.zoom} min={10} max={250}
          change={zoom => change({ ...options, zoom })} />
        <Slider name="Damping" value={options.damping} min={0} max={200} unit=" ms"
          change={damping => change({ ...options, damping })} />
        <div className="switches">
          <label><input type="checkbox" checked={options.resume}
            onChange={e => change({ ...options, resume: e.target.checked })}/>
            Resume automatic travel after 5 seconds</label>
        </div>
        <p className="frequency-hint">Drag to orbit, right-drag to pan, scroll to zoom. Double-click or press 0 to reset.</p>
      </details>
      <details>
        <summary>Rendering</summary>
        <label className="palette">Quality ceiling
          <select value={options.quality} onChange={e => change({ ...options, quality: Number(e.target.value) })}>
            <option value={3}>Automatic</option><option value={2}>Balanced</option>
            <option value={1}>Low</option><option value={0}>Minimum</option>
          </select>
        </label>
        <Slider name="Pixel ratio ceiling" value={options.dpr} min={50} max={180}
          change={dpr => change({ ...options, dpr })} />
        {import.meta.env.DEV && <button onClick={toggleStats}>Diagnostics <kbd>D</kbd></button>}
      </details>
      <button className="reset" onClick={() => resetGlobal()}>Reset Global Settings</button>
    </section>
    <section aria-label={current.name + ' settings'}>
      <div className="section-title">
        <h2>{current.name}</h2>
        {current.preview && <button className="preview" onClick={current.preview} title="Preview a silent kick (K)">
          Preview kick <kbd>K</kbd>
        </button>}
      </div>
      {current.controls}
      <button className="reset" onClick={() => {
        const range = current.reset()
        if (Object.keys(range).length) configure(range)
      }}>Reset Current Visualization</button>
    </section>
    <button className="reset all" onClick={() => resetGlobal(true)}>Reset All Settings</button>
  </section>
}
