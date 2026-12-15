import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AudioEngine } from '../audio/engine'
import { canCapture } from '../audio/capture'
import { defaults } from '../graphics/preset'
import { createSpectrum } from '../graphics/spectrum'
import { View } from '../graphics/view'
import { visualize, type Settings } from '../graphics/visualizer'
import { Bands, bindMeters } from './Bands'
import { Icon } from './Icons'
import { Controls } from './Settings'
import { FrequencyScale } from './FrequencyScale'
import './style.css'

export function App() {
  const [engine] = useState(() => new AudioEngine())
  const [settings] = useState<Settings>(() => ({ display: defaults, view: new View() }))
  const [display, setDisplay] = useState(defaults)
  const meter = display.bars === 1
  const { sharing, pending, error } = useSyncExternalStore(engine.subscribe, engine.getStatus)
  const [panel, setPanel] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [full, setFull] = useState(false)
  const [failure, setFailure] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const bands = useRef<HTMLDivElement>(null)
  const shareButton = useRef<HTMLButtonElement>(null)
  const stats = useRef<HTMLPreElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const active = sharing || pending
  const available = canCapture()
  const canExpand = !!document.fullscreenEnabled

  useEffect(() => visualize(canvas.current!, engine, settings, createSpectrum, () => setFailure(true),
    stats.current, bindMeters(bands.current!), attempt > 0), [attempt, engine, settings])

  useEffect(() => {
    if (!active) setHidden(false)
  }, [active])

  function fullscreen() {
    if (!canExpand) return
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void request.catch(() => setNotice('Fullscreen is unavailable in this window.'))
  }

  function conceal() {
    setPanel(false)
    setHidden(wasHidden => !wasHidden)
  }

  function share() {
    setNotice('')
    setPanel(false)
    setHidden(false)
    void engine.start()
  }

  useEffect(() => {
    const visibility = () => engine.setVisible(!document.hidden)
    const expanded = () => setFull(!!document.fullscreenElement)
    function keys(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.key === 'Escape' || e.key === 'Tab') {
        setHidden(false)
        if (e.key === 'Escape') {
          toolbar.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.focus()
          setPanel(false)
        }
      }
      if (e.key === ' ' && !(e.target instanceof Element && e.target.closest('button, input, summary'))) {
        e.preventDefault()
        const status = engine.getStatus()
        if (status.sharing || status.pending) engine.stop()
        else shareButton.current?.click()
      }
      if (e.key.toLowerCase() === 'h') conceal()
      if (e.key.toLowerCase() === 'f') fullscreen()
      if (import.meta.env.DEV && e.key.toLowerCase() === 'd' && stats.current) {
        stats.current.hidden = !stats.current.hidden
      }
    }
    function away(e: Event) {
      if (!toolbar.current?.contains(e.target as Node)) setPanel(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    document.addEventListener('keydown', keys)
    document.addEventListener('fullscreenchange', expanded)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', engine.stop)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
      document.removeEventListener('keydown', keys)
      document.removeEventListener('fullscreenchange', expanded)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', engine.stop)
      engine.dispose()
    }
  }, [engine])

  return <main>
    <canvas ref={canvas} key={attempt} className={hidden ? 'immersive' : ''}
      aria-label={(meter ? 'Stereo RMS volume.' : 'Frequency spectrum from bass on the left to treble on the right.') +
        ' Drag or use arrows to rotate. Right-drag or Shift and arrows to pan. Plus and minus to zoom, zero to reset.'}
      onClick={() => setHidden(false)} onDoubleClick={fullscreen}/>
    <div className="scale" hidden={hidden} aria-hidden="true">
      {meter ? <span className="volume">Volume · RMS</span> : <FrequencyScale {...display} />}
    </div>
    <div className="navigation" hidden={hidden}>
      <div className="tips">
        <span><Icon name="rotate" size={16}/>Drag to rotate</span>
        <span className="pan"><Icon name="move" size={16}/>Right-drag to pan</span>
        <span><Icon name="scroll" size={16}/><b>Scroll</b><b>Pinch</b> to zoom</span>
      </div>
      <div role="group" aria-label="View controls" className="tools">
        <button className="tool" aria-label="Zoom out" title="Zoom out (−)" onClick={() => settings.view.scale(1 / 1.25)}>
          <Icon name="minus" />
        </button>
        <button className="tool" aria-label="Reset view" title="Reset view (0)" onClick={() => settings.view.reset()}>
          <Icon name="reset" />
        </button>
        <button className="tool" aria-label="Zoom in" title="Zoom in (+)" onClick={() => settings.view.scale(1.25)}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
    {active ? <button className={'capture' + (hidden ? ' compact' : '')}
      onClick={engine.stop} aria-label={pending ? 'Cancel sharing request' : 'Stop sharing system audio'}
      title={pending ? 'Cancel sharing request' : 'Stop sharing system audio (Space)'}>
      <span className="status"><i />{pending ? 'Waiting for permission' : 'System audio'}</span>
      <span><Icon name={pending ? 'close' : 'stop'} size={16}/>{pending ? 'Cancel' : 'Stop'}</span>
    </button> : <div className="prompt" hidden={hidden || failure}>
      <button className="share" aria-label="Share system audio" ref={shareButton} onClick={share} disabled={!available || failure} aria-describedby="hint">
        <Icon name="sound" size={22}/>Share system audio
      </button>
      <p id="hint" role={error ? 'alert' : 'status'}>{error || (!available
        ? (window.isSecureContext ? 'System audio sharing is unavailable in this browser.' : 'Open over HTTPS to share system audio.')
        : <>Choose <strong>Entire Screen</strong> and turn on <strong>system audio</strong>.</>)}</p>
    </div>}
    <header>
      <Bands ref={bands} hidden={hidden} />
      <div className="tools" ref={toolbar} hidden={hidden}>
        <button className="tool" aria-label="Settings" title="Settings" aria-expanded={panel}
          aria-controls="settings" onClick={() => setPanel(!panel)}>
          <Icon name="sliders" />
        </button>
        <Controls open={panel} engine={engine} display={display} onDisplay={next => {
          if (display.minHz !== next.minHz || display.maxHz !== next.maxHz) {
            engine.configure({ minHz: next.minHz, maxHz: next.maxHz })
          }
          settings.display = next
          setDisplay(next)
        }}/>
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
