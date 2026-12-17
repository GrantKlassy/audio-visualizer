import { useEffect, useRef, type RefObject } from 'react'
import type { AudioFrame } from '../audio/metrics'
import type { View } from '../graphics/view'
import { visualize } from '../graphics/visualizer'
import type { GlobalControls } from './useGlobal'
import type { Visualization } from './visualizations'

interface ViewportProps {
  sample: () => AudioFrame
  render: GlobalControls['render']
  mode: Visualization
  view: View
  stats: RefObject<HTMLPreElement | null>
  hidden: boolean
  fallback: boolean
  fail: () => void
  reveal: () => void
}

export function Viewport({ sample, render, mode, view, stats, hidden, fallback, fail, reveal }: ViewportProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<ReturnType<typeof visualize> | null>(null)

  useEffect(() => {
    const host = visualize(canvas.current!, {
      sample, render, view, fail, stats: stats.current, fallback,
    })
    viewport.current = host
    return () => {
      host.dispose()
      viewport.current = null
    }
  }, [sample, render, view, fail, stats, fallback])

  useEffect(() => {
    viewport.current?.select(mode.create)
  })

  return <>
    <canvas ref={canvas} className={hidden ? 'immersive' : ''}
      aria-label={mode.description +
        ' Drag or use arrows to rotate. Right-drag or Shift and arrows to pan. Plus and minus to zoom, double-click or zero to reset.'}
      onClick={reveal}/>
    {!hidden && mode.overlay}
  </>
}
