import { useCallback, useLayoutEffect, useRef } from 'react'
import { useStored } from '../../ui/useStored'
import { Slider } from '../../ui/Slider'
import type { Visualization } from '../../ui/visualizations'
import { createAfterglow } from './preset'
import { paletteNames } from './score'
import { debugDefaults, defaults, type Settings } from './settings'

const initial: Settings = {
  ...defaults, fullMotion: false, debug: import.meta.env.DEV ? debugDefaults : undefined,
}

export function useAfterglow(): Visualization {
  const [settings, change] = useStored('afterglow', initial, {
    sensitivity: [0, 200], punch: [0, 200], decay: [80, 450], shake: [0, 200], weight: [0, 200],
    shockwave: [0, 200], travel: [0, 100], speed: [0, 200], twist: [0, 200], waveform: [0, 200],
    glow: [0, 200], detail: [25, 100], palette: [-1, paletteNames.length - 1], tempo: [50, 200],
  })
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
      change(initial)
      return {}
    },
    preview: previewKick,
    controls: <>
      <details open><summary>Bass &amp; recoil</summary>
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
      </details>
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
