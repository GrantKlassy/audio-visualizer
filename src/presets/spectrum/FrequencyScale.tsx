import type { FrequencyRange } from '../../audio/metrics'

const label = (hz: number) => hz % 1000 === 0 ? hz / 1000 + 'K' : String(hz)

export function FrequencyScale({ minHz, maxHz }: FrequencyRange) {
  const octaves = Math.log2(maxHz / minHz)
  const ticks = []
  for (let hz = 7.8125; hz < maxHz; hz *= 2) {
    const fraction = Math.log2(hz / minHz) / octaves
    if (fraction > 0.055 && fraction < 0.94) {
      ticks.push(<span key={hz} className="tick" style={{ left: 100 * fraction + '%' }}>{label(Math.round(hz))}</span>)
    }
  }
  return <>
    <span style={{ left: 0 }}>{label(minHz)}</span>
    {ticks}
    <span style={{ left: '100%' }}>{label(maxHz)}</span>
    <small>Hz</small>
  </>
}
