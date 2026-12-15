// Original, deterministic 8-bar synth loop. Render once on demand in small
// slices outside the audio thread, then let Web Audio loop the PCM buffer.
const tau = Math.PI * 2
const roots = [55, 43.6535, 65.406, 48.999]
const melody = [4, 6, 8, 9, 12, 8, 6, 12, 4, 8, 6, 9, 8, 12, 6, 8]

export async function demoBuffer(ctx: BaseAudioContext) {
  const rate = 32000
  const audio = ctx.createBuffer(2, rate * 16, rate)
  const left = audio.getChannelData(0), right = audio.getChannelData(1)
  let seed = 157, bassPhase = 0, padPhase = 0
  for (let i = 0; i < audio.length; i++) {
    const t = i / rate
    const beat = t % 0.5, step = t % 0.25, bar = t % 4
    const root = roots[Math.floor(t / 4)]
    const note = root * melody[Math.floor(t * 4) % 16]
    bassPhase += tau * root / rate
    padPhase += tau * root * 2.004 / rate
    const kick = Math.sin(tau * 49 * beat + 4 * (1 - Math.exp(-beat * 95))) * Math.exp(-beat * 17)
    const low = Math.sin(bassPhase) * Math.min(1, beat * 10) * (1 - beat * 2)
    const pad = (Math.sin(padPhase) + Math.sin(bassPhase * 3)) * Math.sin(Math.PI * bar / 4)
    const bell = Math.sin(tau * note * step + 0.7 * Math.sin(2 * tau * note * step))
      * Math.exp(-step * 15) * Math.min(1, step * 400, (0.25 - step) * 120)
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const hat = (seed / 2147483648) * Math.exp(-step * 60) * (beat < 0.25 ? 0.25 : 1)
    const mix = kick * 0.45 + low * 0.29 + pad * 0.074 + hat * 0.085
    const echo = i - rate * 0.375
    left[i] = mix + 0.13 * bell + (echo >= 0 ? right[echo] * 0.18 : 0)
    right[i] = mix + 0.10 * bell + (echo >= 0 ? left[echo] * 0.24 : 0)
    if (i % 32768 === 32767) await new Promise(resolve => setTimeout(resolve, 0))
  }
  for (let i = 0; i < 480; i++) {
    const end = audio.length - 1 - i
    left[end] *= i / 480
    right[end] *= i / 480
  }
  return audio
}

// One sharp, known onset per second, starting at the first non-zero sample.
export function syncBuffer(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate
  const audio = ctx.createBuffer(1, rate, rate)
  const data = audio.getChannelData(0)
  for (let i = 0; i < rate * 0.075; i++) {
    const t = i / rate
    data[i] = 0.48 * Math.cos(tau * 1000 * t) * Math.exp(-t * 90)
  }
  return audio
}
