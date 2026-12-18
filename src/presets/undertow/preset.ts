import { AdditiveBlending, DataTexture, LinearFilter, type Node, RedFormat } from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, cos, float, fract, instanceIndex, mix, positionGeometry, sin,
  smoothstep, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { Metric, waveBins } from '../../audio/metrics'
import type { Preset } from '../../graphics/preset'
import { sheet, stage, type Palette } from '../retro/stage'
import type { undertow } from '../retro/settings'

export const currents: Palette[] = [
  ['Cold fusion', 0xff1368, 0x5421ff, 0x00eaff, 0xe9ffff],
  ['Nightshade', 0x5521ff, 0xff28ba, 0xff9726, 0xfff5ff],
  ['Ion storm', 0x00e8e2, 0x2751ff, 0xbaff17, 0xf2ffd6],
]

const rows = 96
const rate = 48

export function createUndertow(settings: () => typeof undertow, preview: () => boolean): Preset {
  const world = stage(currents, 10.4, 0.15)
  const { motion, scene, camera, ink } = world
  const mesh = sheet(128, 1)
  const material = mesh.material
  material.depthWrite = false
  material.transparent = true
  material.blending = AdditiveBlending
  scene.add(mesh)
  const history = new Uint8Array(waveBins * rows).fill(128)
  const data = new DataTexture(history, waveBins, rows, RedFormat)
  data.magFilter = data.minFilter = LinearFilter
  data.needsUpdate = true
  const time = uniform(0), turn = uniform(0), phase = uniform(0), duration = uniform(1)
  const spin = uniform(1), twist = uniform(1), scatter = uniform(1), width = uniform(1)
  const kick = uniform(0), front = uniform(0), shock = uniform(0), weight = uniform(0)
  const bass = uniform(0), mids = uniform(0), highs = uniform(0)
  const ripple = uniform(0), detail = uniform(0), wave = uniform(1), stride = uniform(1)

  // Each pair of arms is a delayed waveform. Roll old traces through the
  // same 3D flow so they can be inspected edge-on and from the reverse side.
  const id = float(instanceIndex)
  const pair = id.mul(0.5).floor()
  const arm = id.sub(pair.mul(2))
  const row = pair.mul(stride)
  const age = row.sub(1).add(phase).max(0).div(rate)
  const fade = age.div(duration).clamp()
  const t = time.sub(age.mul(0.9))
  const live = smoothstep(0, 0.001, pair).oneMinus()
  const thickness = live.mul(0.041).add(0.036).mul(width)
  function trace(u: Node<'float'>) {
    const axis = u.mul(2).sub(1)
    const scan = fract(u.mul(2)).sub(0.5).abs().mul(2 * (waveBins - 1)).add(0.5).div(waveBins)
    const contour = texture(data, vec2(scan, row.add(0.5).div(rows)), 0).x.mul(255 / 127).sub(128 / 127)
    const curl = sin(u.mul(7.3).add(t.mul(1.26)).add(arm.mul(1.5)))
    const eddy = cos(u.mul(13).sub(t.mul(1.87)).add(curl))
    const bend = sin(t.mul(0.51).add(arm.mul(2.1)))
    const warp = curl.mul(0.55).add(eddy.mul(0.29)).mul(scatter)
    const teeth = sin(u.mul(93).add(t.mul(6))).mul(detail)
    const crest = u.sub(front).abs().mul(-12).exp().mul(shock)
    const twistAngle = u.mul(4.9).add(u.mul(u).mul(1.4)).mul(twist).mul(bend.mul(0.37).add(1))
    const angle = turn.add(arm.mul(Math.PI)).sub(twistAngle).add(warp)
      .add(age.mul(spin).mul(u.mul(1.85).add(1.45))).add(kick.mul(axis).mul(1.2)).add(crest.mul(1.3))
    const vector = vec2(cos(angle), sin(angle))
    const sound = contour.mul(wave).add(teeth).mul(fade.mul(-0.7).add(1))
    const radius = u.mul(3.86).add(0.34).add(sound).add(warp.mul(0.47)).add(weight)
      .add(crest.mul(1.05)).mul(kick.mul(0.33).add(1)).mul(fade.mul(-0.52).add(1))
    const z = sin(u.mul(10).add(t).add(arm.mul(Math.PI))).mul(ripple.add(0.83))
      .add(eddy.mul(0.44)).add(crest).sub(fade.mul(3.9)).add(sound.mul(0.7))
    const center = vec2(sin(t.mul(0.84)), cos(t.mul(0.71))).mul(u.oneMinus()).mul(0.63)
    const point = vec3(vector.mul(radius).add(center), z)
    return cameraViewMatrix.mul(vec4(point, 1))
  }
  // Extrude across the projected tangent. A radial strip would disappear
  // at grazing angles and along the straight sections of a waveform.
  const u = positionGeometry.x.add(0.5)
  const eye = trace(u)
  const next = trace(u.add(0.001))
  const delta = eye.xy.mul(next.z).sub(next.xy.mul(eye.z))
  const normal = vec2(delta.y.negate(), delta.x).div(delta.length().max(0.00001))
  const offset = normal.mul(positionGeometry.y).mul(thickness)
  material.vertexNode = cameraProjectionMatrix.mul(eye.add(vec4(offset, 0, 0)))
  // Follow the spiral from bass at its heart to treble at the tips.
  // Each band widens and brightens its own strip of the palette.
  const [low, mid, high, white] = ink.ramps
  const along = u.add(sin(u.mul(9).sub(t.mul(2.1)).add(arm.mul(Math.PI))).mul(0.065)).sub(fade.mul(0.12))
  const inner = smoothstep(0.2, 0.46, along.sub(bass.mul(0.13)).add(mids.mul(0.06)))
  const outer = smoothstep(0.59, 0.83, along.add(highs.mul(0.16)).sub(mids.mul(0.06)))
  const hue = mix(mix(low, mid, inner), high, outer)
  const energy = mix(mix(bass, mids, inner), highs, outer)
  const intensity = energy.mul(0.33).add(0.42).mul(fade.oneMinus().pow(1.75))
  const color = mix(hue.mul(intensity), mix(hue, white, energy.mul(0.4).add(0.52)), live)
  material.fragmentNode = vec4(varying(color), 1)

  let direction = 1, echo = 0, budget = 0
  return {
    scene, camera, pixelSize: () => settings().resolution,
    resize(w, h, instances) {
      world.resize(w, h)
      budget = instances
    },
    update(dt, audio, view) {
      const s = settings()
      if (!world.update(dt, audio, view, s, preview())) return false
      if (motion.reset) {
        history.fill(128)
        data.needsUpdate = true
        phase.value = 0
      }
      if (audio.live) {
        phase.value += motion.elapsed * rate
        const elapsed = Math.floor(phase.value)
        if (elapsed) {
          history.copyWithin(elapsed * waveBins, 0)
          for (let j = 1; j < elapsed; j++) history.copyWithin(j * waveBins, 0, waveBins)
          phase.value -= elapsed
        }
        for (let i = 0; i < waveBins; i++) {
          history[i] = Math.round(128 + 127 * motion.level * audio.features[Metric.wave + i])
        }
        data.needsUpdate = true
      }
      if (motion.strike) {
        if (!world.preference.matches) direction *= -1
        echo = motion.strike
      }
      const b = motion.bands
      bass.value = Math.max(b[0], b[1], motion.kick)
      mids.value = Math.max(b[2], b[3])
      highs.value = Math.max(b[4], b[5])
      time.value = motion.time
      turn.value += motion.step * direction * (0.8 + b[2] + motion.flux) * s.spin / 100
      spin.value += (direction * (1 + b[3] * 0.56) - spin.value) * (1 - Math.exp(-motion.elapsed * 7))
      twist.value = s.vortex / 100 * (1 + 0.3 * b[1] + 0.26 * Math.sin(motion.time * 0.36))
      scatter.value = s.turbulence / 100 * (0.8 + b[3] + motion.snap * 0.6)
      width.value = s.thickness / 100 * (1 + b[4] + motion.kick)
      wave.value = s.trace / 100 * 0.53
      detail.value = b[5] * 0.13
      ripple.value = motion.flux * 0.78
      weight.value = b[0] * 0.56
      kick.value = motion.recoil
      front.value = Math.min(1.6, motion.age * 2.08)
      shock.value = echo * s.shock / 100 * Math.max(0, 1 - motion.age * 1.53)
      duration.value = s.persistence / 1000
      const count = Math.min(rows, Math.ceil(duration.value * rate) + 1)
      stride.value = Math.max(1, count / (budget < 1200 ? 19 : budget < 3200 ? 32 : 64))
      mesh.geometry.instanceCount = 2 * Math.ceil(count / stride.value)
      return true
    },
    dispose() {
      data.dispose()
      mesh.geometry.dispose()
      material.dispose()
    },
  }
}
