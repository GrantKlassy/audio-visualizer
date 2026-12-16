export const defaults = {
  sensitivity: 100,
  punch: 100,
  decay: 190,
  shake: 100,
  weight: 100,
  shockwave: 100,
  travel: 100,
  speed: 100,
  twist: 100,
  waveform: 100,
  glow: 100,
  detail: 100,
  palette: -1,
}

export type Settings = typeof defaults & { fullMotion?: boolean, debug?: typeof debugDefaults }

export const debugDefaults = {
  loop: false, tempo: 120,
  veil: true, waveform: true, strands: true, glow: true, sparks: true,
}
