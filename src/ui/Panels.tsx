import { useState, useSyncExternalStore } from 'react'
import { envelope } from '../audio/analysis'
import { canCapture, isCapture } from '../audio/capture'
import { names, type AudioEngine, type Source } from '../audio/engine'
import type { Quality } from '../graphics/performance'
import type { Settings } from '../graphics/visualizer'
import { Icon } from './Icons'

const sources: Source[] = ['file', 'tab', 'system', 'microphone', 'demo', 'sync']
const labels = { ...names, demo: 'Demo track', file: 'Open audio file' }
const hints: Partial<Record<Source, string>> = {
  tab: 'Choose a tab and share audio', system: 'Share screen audio if available',
  demo: 'Afterglow', sync: 'Click and flash every second',
}

export function Sources({ engine, select }: { engine: AudioEngine, select: (kind: Source) => void }) {
  const active = useSyncExternalStore(engine.subscribe, engine.getStatus)
  return <section className="panel glass sources" aria-label="Audio sources" id="sources">
    {sources.map(kind => {
      const unavailable = isCapture(kind) && !canCapture(kind)
      const hint = unavailable ? 'Unavailable in this browser' : hints[kind]
      return <button key={kind} onClick={() => select(kind)} disabled={unavailable} aria-pressed={kind === active.kind}>
        <Icon name={kind} />
        <span>{labels[kind]}{hint && <small>{hint}</small>}</span>
        {kind === active.kind && <Icon name="check" size={17}/>}
      </button>
    })}
    <p>Audio stays on this device.</p>
  </section>
}

interface SliderProps {
  name: string
  value: number
  min: number
  max: number
  unit?: string
  change: (value: number) => void
}

function Slider({ name, value, min, max, change, unit = ' ms' }: SliderProps) {
  return <label className="slider">
    <span>{name}<output>{value}{unit}</output></span>
    <input type="range" aria-label={name} min={min} max={max} value={value}
      style={{ backgroundSize: (value - min) / (max - min) * 100 + '% 3px' }}
      onChange={e => change(e.target.valueAsNumber)} />
  </label>
}

const qualities: Quality[] = ['Auto', 'Eco', 'High', 'Ultra']

export function Controls({ engine, settings, volume, adjust, open }: {
  engine: AudioEngine, settings: Settings, volume: number, adjust: (volume: number) => void, open: boolean
}) {
  const { kind } = useSyncExternalStore(engine.subscribe, engine.getStatus)
  const [sensitivity, sensitivityTo] = useState(settings.sensitivity * 100)
  const [response, responseTo] = useState(envelope)
  const [offset, offsetTo] = useState(0)
  const [quality, qualityTo] = useState(settings.quality)
  const live = isCapture(kind)
  function update(field: keyof typeof envelope, value: number) {
    const next = { ...response, [field]: value }
    responseTo(next)
    engine.setEnvelope(next)
  }
  return <section className="panel glass settings" id="settings" aria-label="Settings" hidden={!open}>
    <Slider name="Sensitivity" value={sensitivity} min={0} max={200} unit="%" change={v => {
      settings.sensitivity = v / 100
      sensitivityTo(v)
    }} />
    <div className="quality">
      Graphics quality
      <div role="group" aria-label="Graphics quality">{qualities.map(q =>
        <button key={q} aria-pressed={q === quality} onClick={() => {
          settings.quality = q
          qualityTo(q)
        }}>{q}</button>)}</div>
    </div>
    <Slider name="Visual offset" value={live ? Math.max(0, offset) : offset} min={live ? 0 : -200} max={200}
      change={v => { offsetTo(v); engine.setOffset(v) }} />
    <p>{live ? 'Live inputs support visual delay only.' : 'Negative leads the sound. Positive delays the visuals.'}</p>
    {!live && <div className="narrow">
      <Slider name="Playback volume" value={Math.round(volume * 100)} min={0} max={100} unit="%" change={v => adjust(v / 100)} />
    </div>}
    <details>
      <summary>Audio response</summary>
      <Slider name="Attack" value={response.attackMs} min={1} max={50} change={v => update('attackMs', v)} />
      <Slider name="Release" value={response.releaseMs} min={20} max={400} change={v => update('releaseMs', v)} />
    </details>
  </section>
}
