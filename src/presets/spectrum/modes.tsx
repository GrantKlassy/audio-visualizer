import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { columns } from '../../audio/metrics'
import { Slider } from '../../ui/Slider'
import type { AnalysisControls } from '../../ui/useAudio'
import type { Visualization } from '../../ui/visualizations'
import { FrequencyScale } from './FrequencyScale'
import { createSpectrum } from './preset'
import { defaults, defaultStyle } from './settings'
import './scale.css'

// Both existing readouts use the same LED geometry. Keep the texture, camera
// and uniforms alive when moving between them, including via the Bars slider.
export function useSpectrumModes(analysis: AnalysisControls, selected: string, select: (id: string) => void): Visualization[] {
  const [style, setStyle] = useState(defaultStyle)
  const { settings: { minHz, maxHz }, configure, rate } = analysis
  const bars = selected === 'volume' ? 1 : style.bars
  const display = useRef(defaults)
  useLayoutEffect(() => {
    display.current = { ...style, bars, minHz, maxHz }
  }, [style, bars, minHz, maxHz])
  const create = useCallback(() => createSpectrum(() => display.current), [])

  function changeBars(count: number) {
    if (count > 1) setStyle({ ...style, bars: count })
    select(count === 1 ? 'volume' : 'spectrum')
  }
  function reset() {
    setStyle(defaultStyle)
    select('spectrum')
  }

  const controls = <>
    <Slider name="Sensitivity" value={style.sensitivity} min={0} max={200}
      change={sensitivity => setStyle({ ...style, sensitivity })} />
    {bars > 1 && <Slider name="Bass punch" value={style.bassPunch} min={0} max={200}
      change={bassPunch => setStyle({ ...style, bassPunch })} />}
    <h2>{bars === 1 ? 'Volume' : 'Spectrum'}</h2>
    <Slider name="Bars" value={bars} min={1} max={columns} unit="" change={changeBars} />
    {bars > 1 && <>
      <Slider name="Min frequency" value={minHz} min={5} max={maxHz - 1} unit=" Hz"
        change={minHz => configure({ minHz })} />
      <Slider name="Max frequency" value={maxHz} min={minHz + 1} max={96000} unit=" Hz"
        change={maxHz => configure({ maxHz })} />
      {rate > 0 && maxHz > rate / 2 &&
        <p className="frequency-hint">Bars above {rate / 2000} kHz stay empty.</p>}
    </>}
    <Slider name="Bar gap" value={style.barGap} min={0} max={50}
      change={barGap => setStyle({ ...style, barGap })} />
    <Slider name="3D history speed" value={style.historySpeed} min={25} max={200}
      change={historySpeed => setStyle({ ...style, historySpeed })} />
  </>

  return [
    {
      id: 'spectrum', name: 'Spectrum', create, controls, reset,
      description: 'Frequency spectrum from bass on the left to treble on the right.',
      overlay: <div className="scale" aria-hidden="true"><FrequencyScale minHz={minHz} maxHz={maxHz} /></div>,
    },
    {
      id: 'volume', name: 'Volume (RMS)', create, controls, reset,
      description: 'Stereo RMS volume.',
      overlay: <div className="scale" aria-hidden="true"><span className="volume">Volume · RMS</span></div>,
    },
  ]
}
