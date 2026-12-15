import { useId, useState } from 'react'
import { envelope } from '../audio/analysis'
import type { AudioEngine } from '../audio/engine'
import { columns } from '../audio/metrics'
import { defaults, type DisplaySettings } from '../graphics/preset'

interface SliderProps {
  name: string
  value: number
  min: number
  max: number
  unit?: string
  change: (value: number) => void
}

function Slider({ name, value, min, max, change, unit = '%' }: SliderProps) {
  const id = useId()
  const [draft, setDraft] = useState<string>()
  // Spread the bass octaves out on frequency sliders. The numeric field
  // always works in exact whole units.
  const log = unit === ' Hz'
  const fraction = min === max ? 0 : log ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min)
  return <div className="slider">
    <label htmlFor={id}>{name}</label>
    <span>
      <input type="number" aria-label={name + ' value'} min={min} max={max}
        inputMode="numeric" value={draft ?? value} onFocus={e => e.target.select()}
        onChange={e => {
          setDraft(e.target.value)
          if (e.target.validity.valid && e.target.value) change(e.target.valueAsNumber)
        }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={() => setDraft(undefined)} />{unit.trim()}
    </span>
    <input id={id} type="range" aria-label={name} min={log ? 0 : min} max={log ? 1000 : max}
      value={log ? Math.round(fraction * 1000) : value} aria-valuetext={value + unit}
      disabled={min === max}
      style={{ backgroundSize: fraction * 100 + '% 3px' }}
      onKeyDown={e => {
        if (!log || !e.key.startsWith('Arrow')) return
        e.preventDefault()
        const step = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : -1
        change(Math.max(min, Math.min(max, value + step)))
      }}
      onChange={e => {
        const next = e.target.valueAsNumber
        change(log ? Math.round(min * (max / min) ** (next / 1000)) : next)
      }} />
  </div>
}

export function Controls({ engine, display, onDisplay, open }: {
  engine: AudioEngine, display: DisplaySettings, onDisplay: (display: DisplaySettings) => void, open: boolean
}) {
  const [response, responseTo] = useState(envelope)
  function update(next: typeof envelope) {
    responseTo(next)
    engine.configure(next)
  }
  return <section className="panel" id="settings" aria-label="Settings" hidden={!open}>
    <h2>Response</h2>
    <Slider name="Sensitivity" value={display.sensitivity} min={0} max={200}
      change={sensitivity => onDisplay({ ...display, sensitivity })} />
    <Slider name="Attack" value={response.attackMs} min={1} max={50} unit=" ms"
      change={attackMs => update({ ...response, attackMs })} />
    <Slider name="Release" value={response.releaseMs} min={1} max={400} unit=" ms"
      change={releaseMs => update({ ...response, releaseMs })} />
    <Slider name="Bass punch" value={display.bassPunch} min={0} max={200}
      change={bassPunch => onDisplay({ ...display, bassPunch })} />
    <h2>Spectrum</h2>
    <Slider name="Bars" value={display.bars} min={1} max={columns} unit=""
      change={bars => onDisplay({ ...display, bars })} />
    <Slider name="Min frequency" value={display.minHz} min={5} max={display.maxHz - 1} unit=" Hz"
      change={minHz => onDisplay({ ...display, minHz })} />
    <Slider name="Max frequency" value={display.maxHz} min={display.minHz + 1} max={96000} unit=" Hz"
      change={maxHz => onDisplay({ ...display, maxHz })} />
    {display.bars > 1 && engine.rate > 0 && display.maxHz > engine.rate / 2 &&
      <p className="frequency-hint">Bars above {engine.rate / 2000} kHz stay empty.</p>}
    <Slider name="Bar gap" value={display.barGap} min={0} max={50}
      change={barGap => onDisplay({ ...display, barGap })} />
    <Slider name="3D history speed" value={display.historySpeed} min={25} max={200}
      change={historySpeed => onDisplay({ ...display, historySpeed })} />
    <button onClick={() => { onDisplay(defaults); update(envelope) }}>Reset defaults</button>
  </section>
}
