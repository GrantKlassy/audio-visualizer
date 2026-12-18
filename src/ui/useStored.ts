import { useEffect, useState } from 'react'

type Limits = Record<string, readonly [number, number]>

// Only accept known keys, finite whole slider steps and valid ranges.
// Private browsing or a corrupt entry must never prevent startup.
export function restore<T extends object>(defaults: T, stored: unknown, limits: Limits): T {
  if (!stored || typeof stored !== 'object') return defaults
  const result = { ...defaults }
  for (const key in defaults) {
    const value = (stored as T)[key]
    const fallback = defaults[key]
    if (fallback && typeof fallback === 'object') {
      result[key] = restore(fallback, value, limits)
      continue
    }
    const range = limits[key]
    if (typeof defaults[key] === 'boolean' && typeof value === 'boolean') result[key] = value
    if (range && typeof fallback === 'number' && typeof value === 'number' && Number.isInteger(value) && value >= range[0] && value <= range[1]) {
      result[key] = value
    }
  }
  return result
}

export function useStored<T extends object>(name: string, defaults: T, limits: Limits,
  validate?: (settings: T) => boolean, migrate?: (previous: T) => T) {
  const key = (migrate ? 'audio-visualizer.v2.' : 'audio-visualizer.v1.') + name
  const [settings, change] = useState(() => {
    try {
      // Earlier releases saved even untouched defaults. Upgrade them once,
      // so a subsequent explicit choice of those values still persists.
      const data = localStorage.getItem(key)
      const saved = data === null && migrate
        ? migrate(restore(defaults, JSON.parse(localStorage.getItem('audio-visualizer.v1.' + name) ?? 'null'), limits))
        : restore(defaults, JSON.parse(data ?? 'null'), limits)
      return !validate || validate(saved) ? saved : defaults
    } catch { return defaults }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(settings)) } catch { /* Keep session controls usable. */ }
  }, [key, settings])
  return [settings, change] as const
}
