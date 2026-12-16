export type Input = 'system' | 'microphone'

// iOS can expose a working screen picker that returns video only. No capability
// query distinguishes this from a picker with audio. iPad can identify as a Mac.
export function preferredInput(): Input {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && (navigator.platform === 'MacIntel' || /Macintosh/.test(navigator.userAgent)))
  if (ios) return 'microphone'
  return 'system'
}

export function canCapture(input: Input) {
  const devices = navigator.mediaDevices
  return window.isSecureContext
    && typeof (input === 'microphone' ? devices?.getUserMedia : devices?.getDisplayMedia) === 'function'
    && typeof window.AudioContext === 'function'
    && typeof window.AudioWorkletNode === 'function'
    && 'audioWorklet' in AudioContext.prototype
}

const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
const display = {
  video: { displaySurface: 'monitor' },
  audio: { ...audio, suppressLocalAudioPlayback: false },
  audioSelection: 'preferred',
  systemAudio: 'include',
  windowAudio: 'exclude',
  selfBrowserSurface: 'exclude',
  surfaceSwitching: 'exclude',
} as const

export async function capture(input: Input): Promise<MediaStreamTrack> {
  const stream = input === 'microphone'
    ? await navigator.mediaDevices.getUserMedia({ audio, video: false })
    : await navigator.mediaDevices.getDisplayMedia(display)
  let selected: MediaStreamTrack | undefined
  try {
    if (input === 'system') {
      const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface
      if (surface && surface !== 'monitor') throw new Error('Choose Entire Screen and turn on system audio.')
    }
    selected = stream.getAudioTracks().find(track => track.readyState === 'live')
    if (!selected) throw new Error(input === 'microphone'
      ? 'No live microphone audio was available. Check your microphone and try again.'
      : 'No audio was shared. Turn on system audio under Entire Screen. Some browsers and devices lack this option.')
    return selected
  } finally {
    // Never read video frames. Release every track except the one handed off.
    for (const track of stream.getTracks()) if (track !== selected) track.stop()
  }
}

export function captureError(input: Input, error: unknown) {
  const mic = input === 'microphone'
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return mic
      ? 'Microphone permission denied. Allow access in browser settings.'
      : 'Sharing canceled or permission denied. Try again to share system audio.'
    if (error.name === 'InvalidStateError') return 'Focus this page and try again.'
    if (error.name === 'NotFoundError') return mic ? 'No microphone is available.' : 'No screen is available to share.'
    if (error.name === 'NotReadableError') return mic
      ? 'Check whether another app is using your microphone.'
      : 'Check screen sharing permissions in your system settings.'
  } else if (error instanceof Error) return error.message
  return mic ? 'Could not start the microphone. Please try again.' : 'Could not start system audio. Please try again.'
}
