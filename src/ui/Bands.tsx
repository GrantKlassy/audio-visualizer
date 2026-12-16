import type { Ref } from 'react'
import { Metric, type Features } from '../audio/metrics'

const bands = [
  { label: 'Bass', range: '20–240 Hz', metric: Metric.bass },
  { label: 'Mids', range: '240 Hz–4 kHz', metric: Metric.mid },
  { label: 'Highs', range: '4–18 kHz', metric: Metric.treble },
]

export function Bands({ ref, hidden }: { ref: Ref<HTMLDivElement>, hidden: boolean }) {
  return <div ref={ref} hidden={hidden} className="bands" role="group" aria-label="Frequency levels">
    {bands.map(({ label, range }) =>
      <label key={label} title={range}>{label}<meter aria-label={label} max={20} /></label>)}
  </div>
}

// Drive the small level indicators from the same audio-time sample as the scene.
export function bindMeters(group: HTMLDivElement) {
  const meters = group.querySelectorAll('meter')
  return (metrics: Features) => {
    if (group.hidden) return
    for (let i = 0; i < bands.length; i++) {
      const { metric } = bands[i]
      const level = metric === Metric.bass ? Math.max(metrics[metric], metrics[Metric.punch]) : metrics[metric]
      const value = Math.round(level * 20)
      if (meters[i].value !== value) meters[i].value = value
    }
  }
}
