import { useEffect, useRef, useSyncExternalStore } from 'react'
import { isCapture } from '../audio/capture'
import type { AudioEngine } from '../audio/engine'
import { Icon } from './Icons'

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

function Seek({ engine }: { engine: AudioEngine }) {
  const seek = useRef<HTMLInputElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    function update() {
      const input = seek.current
      if (!input || !time.current || !engine.duration || !Number.isFinite(engine.duration)) return
      input.max = String(engine.duration)
      input.value = String(engine.position)
      input.style.setProperty('--fill', engine.position / engine.duration * 100 + '%')
      const label = clock(engine.position) + ' / ' + clock(engine.duration)
      time.current.textContent = label
      input.setAttribute('aria-valuetext', label)
    }
    update()
    const timer = window.setInterval(update, 250)
    return () => window.clearInterval(timer)
  }, [engine])
  return <div className="seek">
    <input ref={seek} aria-label="Seek" type="range" min="0" step="0.1" defaultValue="0"
      onChange={e => engine.seek(e.target.valueAsNumber)} />
    <span ref={time} />
  </div>
}

const heights = Array.from({ length: 56 }, (_, i) => {
  const x = i / 55
  const envelope = Math.sin(Math.PI * x) ** 0.6 * (0.62 + 0.38 * Math.cos(x * 23 - 1.3))
  return 3 + Math.round((0.55 + Math.sin(i * 54) * 0.45) * envelope * 31)
})

function Wave({ playing }: { playing: boolean }) {
  return <svg aria-hidden="true" className={playing ? 'wave playing' : 'wave'} viewBox="0 0 222 36" preserveAspectRatio="none">
    <defs>
      <linearGradient id="spectrum">
        <stop stopColor="#ff6eaa"/><stop offset=".48" stopColor="#b896ff"/><stop offset="1" stopColor="#60dafa"/>
      </linearGradient>
    </defs>
    <mask id="bars">{heights.map((h, i) =>
      <rect key={i} x={i * 4} y={18 - h / 2} width={2.35} height={h} rx={1.1} fill="white"
        style={{ animationDelay: -(i * 0.177) + 's' }} />
    )}</mask>
    <rect width="100%" height="100%" fill="url(#spectrum)" mask="url(#bars)" />
  </svg>
}

export function Player({ engine, volume, adjust }: {
  engine: AudioEngine, volume: number, adjust: (value: number) => void
}) {
  const { kind, title, playing, pending } = useSyncExternalStore(engine.subscribe, engine.getStatus)
  const live = isCapture(kind)
  const previous = useRef(volume)
  const label = pending ? 'Cancel' : live ? 'Stop capture' : playing ? 'Pause' : 'Play'
  function mute() {
    if (volume > 0) previous.current = volume
    adjust(volume > 0 ? 0 : previous.current || 0.68)
  }
  return <div className={'player glass ' + kind} role="group" aria-label="Playback">
    <button className="play" aria-label={label} title={label + ' (Space)'} onClick={engine.toggle}>
      <Icon name={pending || live ? 'stop' : playing ? 'pause' : 'play'} size={22} />
    </button>
    <div className="track" aria-live="polite">
      <strong title={title}>{title}</strong>
      <span>{pending ? 'Connecting…' : live ? 'Live capture' : kind === 'demo' ? 'Demo track' :
        kind === 'sync' ? '1 click per second' : 'Local file'}</span>
    </div>
    {kind === 'file' ? <Seek engine={engine}/> : <Wave playing={playing && !live} />}
    {!live && <div className="volume">
      <button aria-label={volume ? 'Mute' : 'Unmute'} title={volume ? 'Mute' : 'Unmute'} onClick={mute}>
        <Icon name={volume ? 'volume' : 'mute'} />
      </button>
      <input type="range" aria-label="Volume" min={0} max={100} value={Math.round(volume * 100)}
        style={{ backgroundSize: volume * 100 + '% 3px' }}
        onChange={e => adjust(e.target.valueAsNumber / 100)} />
    </div>}
  </div>
}
