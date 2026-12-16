import { frequencies } from '../../audio/metrics'

export const defaultStyle = {
  bars: 96,
  sensitivity: 125,
  bassPunch: 100,
  barGap: 14,
  historySpeed: 100,
}

export const defaults = { ...frequencies, ...defaultStyle }
export type SpectrumSettings = typeof defaults
