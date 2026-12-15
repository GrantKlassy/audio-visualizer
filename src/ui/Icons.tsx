const strokes = {
  sound: 'M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4',
  down: 'm6 9 6 6 6-6',
  sliders: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  full: 'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4',
  exit: 'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5',
  hide: 'm3 3 18 18M10.5 5.2 12 5c6 0 10 7 10 7a18 18 0 0 1-3 4m-3 2.2q-2 .8-4 .8C6 19 2 12 2 12a21 21 0 0 1 4-4.8m4.1 2.9a2.7 2.7 0 0 0 3.8 3.8',
  volume: 'M11 4 5.5 9H2v6h3.5l5.5 5ZM15 8.5a5 5 0 0 1 0 7M18 5.3a9.4 9.4 0 0 1 0 13.4',
  mute: 'M11 4 5.5 9H2v6h3.5l5.5 5ZM16 10l5 5m0-5-5 5',
  microphone: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
  file: 'M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  tab: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM2 9h20M6 6.5h.1',
  system: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 13v4m-4 0h8',
  demo: 'M9 17V5l11-2v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Zm11-2a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0ZM9 9l11-2',
  sync: 'M2 12h5l3-9 4 18 3-9h5',
  check: 'm4 12 5 5L20 6',
  close: 'm6 6 12 12M6 18 18 6',
  play: 'M6 4.8a1.5 1.5 0 0 1 2.24-1.3L20 10.7a1.5 1.5 0 0 1 0 2.6L8.24 20.5A1.5 1.5 0 0 1 6 19.2Z',
  pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
  stop: 'M5 5h14v14H5z',
}

export type IconName = keyof typeof strokes
export function Icon({ name, size = 20 }: { name: IconName, size?: number }) {
  const solid = name === 'play' || name === 'pause' || name === 'stop'
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth={solid ? 0.8 : 1.7} strokeLinecap="round" strokeLinejoin="round">
    <path d={strokes[name]} />
  </svg>
}
