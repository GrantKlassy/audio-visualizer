import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AudioEngine, type Source } from '../audio/engine'
import { isCapture } from '../audio/capture'
import { createVeil } from '../graphics/veil'
import { visualize, type Settings } from '../graphics/visualizer'
import { Icon } from './Icons'
import { Controls, Sources } from './Panels'
import { Player } from './Player'
import './style.css'

type Panel = 'sources' | 'settings'

export function App() {
  const [engine] = useState(() => new AudioEngine())
  const [settings] = useState<Settings>(() => ({ sensitivity: 1, quality: 'Auto' }))
  const status = useSyncExternalStore(engine.subscribe, engine.getStatus)
  const [volume, setVolume] = useState(0.68)
  const [panel, setPanel] = useState<Panel>()
  const [hidden, setHidden] = useState(false)
  const [full, setFull] = useState(false)
  const [failure, setFailure] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const stats = useRef<HTMLPreElement>(null)
  const flash = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const active = isCapture(status.kind)
  const canExpand = !!document.fullscreenEnabled

  useEffect(() => visualize(canvas.current!, engine, settings, createVeil, () => setFailure(true),
    stats.current, flash.current, attempt > 0), [attempt, engine, settings])

  function fullscreen() {
    if (!canExpand) return
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void request.catch(() => setNotice('Fullscreen is unavailable in this window.'))
  }

  function conceal() {
    setPanel(undefined)
    setHidden(wasHidden => !wasHidden)
  }

  function select(kind: Source) {
    setNotice('')
    setPanel(undefined)
    if (kind === 'file') file.current?.click()
    else void engine.select(kind)
  }

  function adjust(value: number) {
    setVolume(value)
    engine.setVolume(value)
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
          setPanel(undefined)
        }
      }
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        void engine.toggle()
      }
      if (e.key.toLowerCase() === 'h') conceal()
      if (e.key.toLowerCase() === 'f') fullscreen()
      if (import.meta.env.DEV && e.key.toLowerCase() === 'd' && stats.current) {
        stats.current.hidden = !stats.current.hidden
      }
    }
    function away(e: Event) {
      if (!toolbar.current?.contains(e.target as Node)) setPanel(undefined)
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

  const error = notice || status.error
  return <main>
    <canvas ref={canvas} key={attempt} aria-label="Audio-reactive particle sculpture" className={hidden ? 'immersive' : ''}
      onClick={() => setHidden(false)} onDoubleClick={fullscreen}/>
    <div className="flash" hidden ref={flash} />
    <input type="file" accept="audio/*,.flac,.m4a,.wav,.ogg,.mp3" ref={file} hidden
      onChange={e => {
        const item = e.target.files?.[0]
        if (item) void engine.select('file', item)
        e.target.value = ''
      }}/>
    <div className="interface" hidden={hidden}>
      <header>
        <div className="brand"><img src={import.meta.env.BASE_URL + "mark.svg"} alt=""/>Aether</div>
        <div className="tools" ref={toolbar}>
          <button aria-expanded={panel === 'sources'} aria-controls="sources" className="source glass"
            aria-label="Audio source" onClick={() => setPanel(panel === 'sources' ? undefined : 'sources')}>
            <Icon name="sound" size={18}/><span>Audio source</span><span className="short">Source</span><Icon name="down" size={15}/>
          </button>
          {panel === 'sources' && <Sources select={select} engine={engine}/>}
          <button className="tool glass" aria-label="Settings" title="Settings" aria-expanded={panel === 'settings'}
            aria-controls="settings" onClick={() => setPanel(panel === 'settings' ? undefined : 'settings')}>
            <Icon name="sliders" />
          </button>
          <Controls open={panel === 'settings'} engine={engine} settings={settings} volume={volume} adjust={adjust}/>
          <button className="tool glass" aria-label="Hide controls" title="Hide controls (H) · Tap to show"
            onClick={conceal}><Icon name="hide"/></button>
          {canExpand && <button className="tool glass" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
            title="Toggle fullscreen (F)" onClick={fullscreen}><Icon name={full ? 'exit' : 'full'} size={18} /></button>}
        </div>
      </header>
      <Player engine={engine} volume={volume} adjust={adjust} />
    </div>
    {active && <button className="capture glass" onClick={engine.stop} aria-label="End capture">
      <i />{status.pending ? 'Connecting' : status.title}<Icon name="stop" size={15}/>
    </button>}
    {failure && <div role="alert" className="failure glass">
      <p>Graphics interrupted. This visualizer needs WebGPU or WebGL2.</p>
      <button onClick={() => { setAttempt(attempt + 1); setFailure(false) }}>Retry with WebGL2</button>
    </div>}
    {error && <div role="alert" className="notice glass">{error}
      <button aria-label="Dismiss" onClick={() => { if (notice) setNotice(''); else engine.stop() }}><Icon name="close"/></button>
    </div>}
    {import.meta.env.DEV && <pre className="stats" ref={stats} hidden={!new URLSearchParams(location.search).has('stats')} />}
  </main>
}
