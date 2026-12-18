export const common = {
  resolution: 240, palette: -1, cycle: 100, punch: 100, decay: 240,
  transients: 100, speed: 100,
}
export type RetroSettings = typeof common

export const undertow = {
  ...common, resolution: 576, cycle: 170, persistence: 1150, vortex: 100, turbulence: 100,
  trace: 100, thickness: 100, spin: 100, shock: 100,
}

export const depthCharge = {
  ...common, resolution: 480, sectors: 20, rings: 13, tension: 100, damping: 100,
  resonance: 100, swell: 100, radius: 100,
}

export const parallax = {
  ...common, symmetry: 6, layers: 12, fold: 100, twist: 100, aperture: 100, travel: 100,
  stripes: 100, spin: 100,
}

export const supercoil = {
  ...common, resolution: 576, strands: 18, weave: 100, thickness: 100, spin: 100, current: 100,
}
