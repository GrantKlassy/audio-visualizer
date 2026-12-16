import type { Ref } from 'react'
import { canCapture, type Input } from '../audio/capture'
import { Icon } from './Icons'

interface CaptureProps {
  input: Input
  pending: boolean
  sharing: boolean
  error?: string
  hidden: boolean
  failure: boolean
  startButton: Ref<HTMLButtonElement>
  start: () => void
  stop: () => void
}

export function Capture({ input, pending, sharing, error, hidden, failure, startButton, start, stop }: CaptureProps) {
  const mic = input === 'microphone'
  const available = canCapture(input)
  if (sharing || pending) {
    const cancel = mic ? 'Cancel microphone request' : 'Cancel sharing request'
    const label = pending ? cancel : mic ? 'Stop microphone' : 'Stop sharing system audio'
    return <button className={'capture' + (hidden ? ' compact' : '')}
      onClick={stop} aria-label={label} title={label + ' (Space)'}>
      <span className="status"><i /><span>{pending ? 'Waiting for permission' : mic ? 'Microphone' : 'System audio'}</span></span>
      <span><Icon name={pending ? 'close' : 'stop'} size={16}/><span>{pending ? 'Cancel' : 'Stop'}</span></span>
    </button>
  }

  const action = mic ? 'Use microphone' : 'Share system audio'
  const unavailable = !window.isSecureContext ? 'Open over HTTPS to capture audio.'
    : mic ? 'Microphone capture is unavailable in this browser.' : 'System audio sharing is unavailable in this browser.'
  const hint = mic
    ? 'iOS can’t share system audio here. The mic picks up nearby sound.'
    : <>Choose <strong>Entire Screen</strong> and turn on <strong>system audio</strong>.</>
  return <div className="prompt" hidden={hidden || failure}>
    <button className="share" aria-label={action} ref={startButton} onClick={start}
      disabled={!available || failure} aria-describedby="hint">
      <Icon name={mic ? 'mic' : 'sound'} size={22}/>{action}
    </button>
    <p id="hint" role={error ? 'alert' : 'status'}>{error || (available ? hint : unavailable)}</p>
  </div>
}
