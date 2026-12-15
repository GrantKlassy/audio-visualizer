export type Capture = 'microphone' | 'tab' | 'system'

export function isCapture(kind: string): kind is Capture {
  return kind === 'microphone' || kind === 'tab' || kind === 'system'
}

export function canCapture(kind: Capture) {
  if (!window.isSecureContext) return false
  return typeof navigator.mediaDevices?.[kind === 'microphone' ? 'getUserMedia' : 'getDisplayMedia'] === 'function'
}

export function stopStream(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
}

export async function capture(kind: Capture): Promise<MediaStream> {
  if (!canCapture(kind)) throw new Error('Capture unavailable. Try a local file or the demo track.')
  if (kind === 'microphone') {
    return navigator.mediaDevices.getUserMedia({
      audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false },
    })
  }

  // These are chooser hints. Only the returned audio track proves support.
  const options = {
    video: { displaySurface: kind === 'tab' ? 'browser' : 'monitor' },
    audio: { suppressLocalAudioPlayback: false } as MediaTrackConstraints,
    systemAudio: kind === 'system' ? 'include' : 'exclude',
    selfBrowserSurface: 'exclude',
  }
  const stream = await navigator.mediaDevices.getDisplayMedia(options)
  for (const track of stream.getVideoTracks()) track.stop()
  if (!stream.getAudioTracks().some(track => track.readyState === 'live')) {
    stopStream(stream)
    throw new Error('No audio was shared. Enable “Share audio” if available, or choose a file.')
  }
  return stream
}
