import { useState } from 'react'
import { envelope } from '../audio/analysis'
import type { AudioEngine } from '../audio/engine'
import type { Settings } from '../graphics/visualizer'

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

export function Controls({ engine, settings, open }: {
  engine: AudioEngine, settings: Settings, open: boolean
}) {
  const [sensitivity, sensitivityTo] = useState(settings.sensitivity * 100)
  const [response, responseTo] = useState(envelope)
  function update(field: keyof typeof envelope, value: number) {
    const next = { ...response, [field]: value }
    responseTo(next)
    engine.setEnvelope(next)
  }
  return <section className="panel" id="settings" aria-label="Settings" hidden={!open}>
    <Slider name="Sensitivity" value={sensitivity} min={0} max={200} unit="%" change={v => {
      settings.sensitivity = v / 100
      sensitivityTo(v)
    }} />
    <Slider name="Attack" value={response.attackMs} min={1} max={50} change={v => update('attackMs', v)} />
    <Slider name="Release" value={response.releaseMs} min={20} max={400} change={v => update('releaseMs', v)} />
  </section>
}
