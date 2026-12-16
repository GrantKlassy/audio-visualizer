const strokes = {
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6',
  sound: 'M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  reset: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M10 10h4v4h-4z',
  move: 'M3 12h18M12 3v18M6 9l-3 3 3 3m12-6 3 3-3 3M9 6l3-3 3 3m-6 12 3 3 3-3',
  rotate: 'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  scroll: 'M6 8a6 6 0 1 1 12 0v8a6 6 0 1 1-12 0zM12 6v4',
  sliders: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  full: 'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4',
  exit: 'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5',
  hide: 'm3 3 18 18M10.5 5.2 12 5c6 0 10 7 10 7a18 18 0 0 1-3 4m-3 2.2q-2 .8-4 .8C6 19 2 12 2 12a21 21 0 0 1 4-4.8m4.1 2.9a2.7 2.7 0 0 0 3.8 3.8',
  close: 'm6 6 12 12M6 18 18 6',
  stop: 'M5 5h14v14H5z',
}

export type IconName = keyof typeof strokes
export function Icon({ name, size = 20 }: { name: IconName, size?: number }) {
  const solid = name === 'stop'
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth={solid ? 0.8 : 1.7} strokeLinecap="round" strokeLinejoin="round">
    <path d={strokes[name]} />
  </svg>
}
