import { useEffect, useRef, type RefObject } from 'react'
import type { AudioFrame } from '../audio/metrics'
import type { View } from '../graphics/view'
import { visualize } from '../graphics/visualizer'
import { bindMeters } from './Bands'
import type { Visualization } from './visualizations'

interface ViewportProps {
  sample: () => AudioFrame
  mode: Visualization
  view: View
  meters: RefObject<HTMLDivElement | null>
  stats: RefObject<HTMLPreElement | null>
  hidden: boolean
  fallback: boolean
  fail: () => void
  reveal: () => void
  fullscreen: () => void
}

export function Viewport({ sample, mode, view, meters, stats, hidden, fallback, fail, reveal, fullscreen }: ViewportProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<ReturnType<typeof visualize> | null>(null)

  useEffect(() => {
    const host = visualize(canvas.current!, {
      sample, view, fail, stats: stats.current, showLevels: bindMeters(meters.current!), fallback,
    })
    viewport.current = host
    return () => {
      host.dispose()
      viewport.current = null
    }
  }, [sample, view, fail, stats, meters, fallback])

  useEffect(() => {
    viewport.current?.select(mode.create)
  })

  return <>
    <canvas ref={canvas} className={hidden ? 'immersive' : ''}
      aria-label={mode.description +
        ' Drag or use arrows to rotate. Right-drag or Shift and arrows to pan. Plus and minus to zoom, zero to reset.'}
      onClick={reveal} onDoubleClick={fullscreen}/>
    {!hidden && mode.overlay}
  </>
}
