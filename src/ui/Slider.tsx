import { useId, useState } from 'react'

interface SliderProps {
  name: string
  value: number
  min: number
  max: number
  unit?: string
  change: (value: number) => void
}

export function Slider({ name, value, min, max, change, unit = '%' }: SliderProps) {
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
