import { useCallback, useLayoutEffect, useRef } from 'react'
import { columns, frequencies } from '../../audio/metrics'
import { useStored } from '../../ui/useStored'
import { Slider } from '../../ui/Slider'
import type { AnalysisControls } from '../../ui/useAudio'
import type { Visualization } from '../../ui/visualizations'
import { FrequencyScale } from './FrequencyScale'
import { createSpectrum } from './preset'
import { defaults, defaultStyle } from './settings'
import './scale.css'

export function useSpectrum(analysis: AnalysisControls): Visualization {
  const [style, setStyle] = useStored('spectrum', defaultStyle, {
    sensitivity: [0, 200], bassPunch: [0, 200], bars: [2, columns], barGap: [0, 50], historySpeed: [25, 200],
  })
  const { settings: { minHz, maxHz }, configure, rate } = analysis
  const display = useRef(defaults)
  useLayoutEffect(() => {
    display.current = { ...style, minHz, maxHz }
  }, [style, minHz, maxHz])
  const create = useCallback(() => createSpectrum(() => display.current), [])

  return {
    id: 'spectrum', name: 'Spectrum', create,
    description: 'Frequency spectrum from bass on the left to treble on the right.',
    overlay: <div className="scale" aria-hidden="true"><FrequencyScale minHz={minHz} maxHz={maxHz} /></div>,
    reset: () => { setStyle(defaultStyle); return frequencies },
    controls: <>
      <details open><summary>Bars &amp; frequency range</summary>
        <Slider name="Sensitivity" value={style.sensitivity} min={0} max={200}
          change={sensitivity => setStyle({ ...style, sensitivity })} />
        <Slider name="Bass punch" value={style.bassPunch} min={0} max={200}
          change={bassPunch => setStyle({ ...style, bassPunch })} />
        <Slider name="Bars" value={style.bars} min={2} max={columns} unit=""
          change={bars => setStyle({ ...style, bars })} />
        <Slider name="Min frequency" value={minHz} min={5} max={maxHz - 1} unit=" Hz"
          change={minHz => configure({ minHz })} />
        <Slider name="Max frequency" value={maxHz} min={minHz + 1} max={96000} unit=" Hz"
          change={maxHz => configure({ maxHz })} />
        {rate > 0 && maxHz > rate / 2 &&
          <p className="frequency-hint">Bars above {rate / 2000} kHz stay empty.</p>}
        <Slider name="Bar gap" value={style.barGap} min={0} max={50}
          change={barGap => setStyle({ ...style, barGap })} />
        <Slider name="3D history speed" value={style.historySpeed} min={25} max={200}
          change={historySpeed => setStyle({ ...style, historySpeed })} />
      </details>
    </>,
  }
}
