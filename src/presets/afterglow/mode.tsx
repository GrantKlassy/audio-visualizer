import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { analysisDefaults } from '../../audio/settings'
import type { AnalysisControls } from '../../ui/useAudio'
import { Slider } from '../../ui/Slider'
import type { Visualization } from '../../ui/visualizations'
import { createAfterglow } from './preset'
import { paletteNames } from './score'
import { debugDefaults, defaults, type Settings } from './settings'

export function useAfterglow(analysis: AnalysisControls): Visualization {
  const [settings, change] = useState<Settings>(defaults)
  const display = useRef(settings)
  const preview = useRef(false)
  useLayoutEffect(() => { display.current = settings }, [settings])
  const create = useCallback(() => createAfterglow(() => display.current, () => {
    const requested = preview.current
    preview.current = false
    return requested
  }), [])
  const previewKick = () => { preview.current = true }

  function slider(key: keyof typeof defaults, name: string, max = 200, min = 0, unit = '%') {
    return <Slider name={name} min={min} max={max} unit={unit} value={settings[key]}
      change={value => change({ ...settings, [key]: value })}/>
  }

  return {
    id: 'afterglow', name: 'Afterglow', create,
    description: 'Afterglow. Luminous waveform ribbons spiral into a tunnel of past sound.',
    reset: () => {
      change(defaults)
      return { kickThreshold: analysisDefaults.kickThreshold }
    },
    preview: previewKick,
    controls: <>
      <div className="section-title">
        <h2>Bass</h2>
        <button className="preview" onClick={previewKick} title="Preview the motion without playing audio (K)">
          Preview kick <kbd>K</kbd>
        </button>
      </div>
      <div className="switches reduced">
        <label><input type="checkbox" checked={!!settings.fullMotion}
          onChange={e => change({ ...settings, fullMotion: e.target.checked })}/>
          Allow full motion and shake despite system preference</label>
      </div>
      {slider('punch', 'Bass punch')}
      {slider('decay', 'Kick decay', 450, 80, ' ms')}
      {slider('shake', 'Camera shake')}
      {slider('weight', 'Sustained bass')}
      {slider('shockwave', 'Shockwave')}
      <Slider name="Kick threshold" value={analysis.settings.kickThreshold} min={8} max={90}
        change={kickThreshold => analysis.configure({ kickThreshold })}/>
      <details>
        <summary>Motion &amp; detail</summary>
        {slider('travel', 'Camera travel', 100)}
        {slider('speed', 'Flow speed')}
        {slider('twist', 'Twist')}
        {slider('detail', 'Detail', 100, 25)}
      </details>
      <details>
        <summary>Light &amp; waveform</summary>
        <label className="palette">Palette
          <select value={settings.palette} onChange={e => change({ ...settings, palette: Number(e.target.value) })}>
            <option value={-1}>Automatic</option>
            {paletteNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        {slider('glow', 'Glow')}
        {slider('waveform', 'Waveform depth')}
        {slider('sensitivity', 'Sensitivity')}
      </details>
      {import.meta.env.DEV && <DebugControls debug={settings.debug ?? debugDefaults}
        update={debug => change({ ...settings, debug })}/>}
    </>,
  }
}

type Debug = typeof debugDefaults
function DebugControls({ debug, update }: { debug: Debug, update: (settings: Debug) => void }) {
  function toggle(key: Exclude<keyof Debug, 'tempo'>, label: string) {
    return <label><input type="checkbox" checked={debug[key]}
      onChange={e => update({ ...debug, [key]: e.target.checked })}/>{label}</label>
  }
  return <details>
    <summary>Afterglow debug</summary>
    <div className="switches">{toggle('loop', 'Loop preview when idle')}</div>
    <Slider name="Preview tempo" value={debug.tempo} min={50} max={200} unit=" BPM"
      change={tempo => update({ ...debug, tempo })}/>
    <div className="switches">
      {toggle('veil', 'Membrane')}
      {toggle('waveform', 'Waveform')}
      {toggle('strands', 'Strands')}
      {toggle('glow', 'Soft lights')}
      {toggle('sparks', 'Sparks')}
    </div>
  </details>
}
