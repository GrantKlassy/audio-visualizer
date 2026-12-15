export function canCapture() {
  return window.isSecureContext
    && typeof navigator.mediaDevices?.getDisplayMedia === 'function'
    && typeof window.AudioContext === 'function'
    && typeof window.AudioWorkletNode === 'function'
    && 'audioWorklet' in AudioContext.prototype
}

export async function capture(): Promise<MediaStreamTrack> {
  // Chooser hints cannot force the selection or guarantee an audio track.
  const options = {
    video: { displaySurface: 'monitor' },
    audio: {
      echoCancellation: false, noiseSuppression: false, autoGainControl: false,
      suppressLocalAudioPlayback: false,
    },
    audioSelection: 'preferred',
    systemAudio: 'include',
    windowAudio: 'exclude',
    selfBrowserSurface: 'exclude',
    surfaceSwitching: 'exclude',
  } as const
  const stream = await navigator.mediaDevices.getDisplayMedia(options)
  const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface
  const wrongSurface = surface && surface !== 'monitor'
  const audio = stream.getAudioTracks().find(track => track.readyState === 'live')

  // Display capture requires video. Discard it immediately, and keep only
  // one live audio track for the engine to own after a successful request.
  for (const track of stream.getTracks()) {
    if (wrongSurface || track !== audio) track.stop()
  }
  if (wrongSurface) throw new Error('Choose Entire Screen and turn on system audio.')
  if (!audio) throw new Error('No audio was shared. Turn on system audio under Entire Screen. Some browsers and devices lack this option.')
  return audio
}
