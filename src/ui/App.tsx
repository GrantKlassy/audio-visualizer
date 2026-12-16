import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { View } from '../graphics/view'
import { Capture } from './Capture'
import { Icon } from './Icons'
import { Navigation } from './Navigation'
import { Controls } from './Settings'
import { useAudio } from './useAudio'
import { Viewport } from './Viewport'
import { useVisualizations } from './visualizations'
import './style.css'

export function App() {
  const { input, sample, start: capture, stop, status, analysis } = useAudio()
  const visuals = useVisualizations(analysis)
  const [view] = useState(() => new View())
  const [panel, setPanel] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [full, setFull] = useState(false)
  const [failure, setFailure] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const startButton = useRef<HTMLButtonElement>(null)
  const stats = useRef<HTMLPreElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const active = status.sharing || status.pending
  const canExpand = !!document.fullscreenEnabled
  const fail = useCallback(() => setFailure(true), [])

  useEffect(() => {
    if (!active) setHidden(false)
  }, [active])

  useEffect(() => {
    view.reset()
  }, [view, visuals.current.id])

  function fullscreen() {
    if (!canExpand) return
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void request.catch(() => setNotice('Fullscreen is unavailable in this window.'))
  }

  function conceal() {
    if (stats.current) stats.current.hidden = true
    setPanel(false)
    setHidden(wasHidden => !wasHidden)
  }

  function start() {
    setNotice('')
    setPanel(false)
    setHidden(false)
    void capture()
  }

  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
    if (e.key === 'Escape' || e.key === 'Tab') {
      setHidden(false)
      if (e.key === 'Escape') {
        toolbar.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.focus()
        setPanel(false)
      }
    }
    if (e.key === ' ' && !(e.target instanceof Element && e.target.closest('button, input, summary, select'))) {
      e.preventDefault()
      if (active) stop()
      else startButton.current?.click()
    }
    if (e.key === '[' || e.key === ']') visuals.step(e.key === '[' ? -1 : 1)
    if (e.key.toLowerCase() === 'k') visuals.current.preview?.()
    if (e.key.toLowerCase() === 'h') conceal()
    if (e.key.toLowerCase() === 'f') fullscreen()
    if (import.meta.env.DEV && e.key.toLowerCase() === 'd' && stats.current) {
      stats.current.hidden = !stats.current.hidden
    }
  })

  useEffect(() => {
    const expanded = () => setFull(!!document.fullscreenElement)
    function away(e: Event) {
      if (!toolbar.current?.contains(e.target as Node)) setPanel(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    document.addEventListener('keydown', keys)
    document.addEventListener('fullscreenchange', expanded)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
      document.removeEventListener('keydown', keys)
      document.removeEventListener('fullscreenchange', expanded)
    }
  }, [])

  return <main data-visualization={visuals.current.id}>
    <Viewport key={attempt} sample={sample} mode={visuals.current} view={view}
      stats={stats} hidden={hidden} fallback={attempt > 0} fail={fail}
      reveal={() => setHidden(false)} fullscreen={fullscreen} />
    <Navigation view={view} hidden={hidden}/>
    <Capture input={input} {...status} startButton={startButton} start={start} stop={stop}
      hidden={hidden} failure={failure}/>
    <header>
      <div className="tools" ref={toolbar} hidden={hidden}>
        <select className="picker" aria-label="Visualization" value={visuals.current.id}
          title="Switch visualization ([ or ])" onChange={e => visuals.select(e.target.value)}>
          {visuals.modes.map(mode => <option key={mode.id} value={mode.id}>{mode.name}</option>)}
        </select>
        <button className="tool" aria-label="Settings" title="Settings" aria-expanded={panel}
          aria-controls="settings" onClick={() => setPanel(!panel)}>
          <Icon name="sliders" />
        </button>
        <Controls key={visuals.current.id} open={panel} current={visuals.current} analysis={analysis}
          toggleStats={() => { if (stats.current) stats.current.hidden = !stats.current.hidden }}/>
        <button className="tool" aria-label="Hide controls" title="Hide controls (H) · Tap to show"
          onClick={conceal}><Icon name="hide"/></button>
        {canExpand && <button className="tool" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
          title="Toggle fullscreen (F)" onClick={fullscreen}><Icon name={full ? 'exit' : 'full'} size={18} /></button>}
      </div>
    </header>
    {failure && <div role="alert" className="failure panel">
      <p>Graphics interrupted. This visualizer needs WebGPU or WebGL2.</p>
      <button onClick={() => { setAttempt(attempt + 1); setFailure(false) }}>Retry with WebGL2</button>
    </div>}
    {notice && <div role="alert" className="notice panel">{notice}
      <button aria-label="Dismiss" onClick={() => setNotice('')}><Icon name="close"/></button>
    </div>}
    {import.meta.env.DEV && <pre className="stats" ref={stats} hidden={!new URLSearchParams(location.search).has('stats')} />}
  </main>
}
