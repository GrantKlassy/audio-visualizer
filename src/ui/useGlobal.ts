import { useLayoutEffect, useRef } from 'react'
import { cameraDefaults, type View } from '../graphics/view'
import { renderDefaults } from '../graphics/performance'
import { useStored } from './useStored'

const defaults = { ...cameraDefaults, ...renderDefaults }

export function useGlobal(view: View) {
  const [settings, change] = useStored('global', defaults, {
    rotation: [10, 250], pan: [10, 250], zoom: [10, 250], damping: [0, 200],
    quality: [0, 3], dpr: [50, 180],
  })
  const render = useRef(settings)
  useLayoutEffect(() => {
    view.options = settings
    render.current = settings
  }, [view, settings])
  return { settings, change, render, reset: () => change(defaults) }
}

export type GlobalControls = ReturnType<typeof useGlobal>
