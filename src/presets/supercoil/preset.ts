import {
  cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, float, fract, instanceIndex, mix,
  normalize, positionGeometry, sin, smoothstep, uniform, varying, vec3, vec4,
} from 'three/tsl'
import type { Preset } from '../../graphics/preset'
import { sheet, stage, type Palette } from '../retro/stage'
import type { supercoil } from '../retro/settings'

export const coils: Palette[] = [
  ['Hot wire', 0x36036e, 0xff1363, 0xffad22, 0x47fff5],
  ['Blue shift', 0x18075b, 0x374aff, 0x23ffe5, 0xf9ff8c],
  ['Wild berry', 0x2c0052, 0xad18ff, 0xff59ce, 0xffdf7f],
]

export function createSupercoil(settings: () => typeof supercoil, preview: () => boolean): Preset {
  const world = stage(coils, 10.6, 0.15)
  const { camera, ink, motion, scene } = world
  const mesh = sheet(240, 1)
  scene.add(mesh)
  const strands = uniform(1), t = uniform(0), turn = uniform(0), current = uniform(0)
  const width = uniform(1), weave = uniform(1), kick = uniform(0), breath = uniform(0)
  const twist = uniform(0), charge = uniform(0), spark = uniform(0)

  // A (2, 3) torus knot. Its tangent always has a horizontal component,
  // so the strand frame closes without a seam or a flip at the crossings.
  const u = positionGeometry.x.add(0.5)
  const a = u.mul(2 * Math.PI)
  const azimuth = a.mul(2).add(turn)
  const lobe = a.mul(3).add(t.mul(0.64))
  const radial = vec3(cos(azimuth), sin(azimuth), 0)
  const across = vec3(radial.y.negate(), radial.x, 0)
  const up = vec3(0, 0, 1)
  const spread = weave.mul(1.12).add(breath).min(2.04)
  const radius = cos(lobe).mul(spread).add(2.32).add(kick.mul(0.62)).max(0.12)
  const lift = weave.mul(1.34).add(kick.mul(0.58))
  const center = radial.mul(radius).add(up.mul(sin(lobe).mul(lift)))
  const tangent = normalize(across.mul(radius.mul(2)).sub(radial.mul(sin(lobe).mul(spread).mul(3)))
    .add(up.mul(cos(lobe).mul(lift).mul(3))))
  const normal = normalize(cross(tangent, up))
  const binormal = cross(tangent, normal)

  // Wind the ribbons around the cable. Pulse trains run through the
  // crossings independently of the slow rotation of the entire knot.
  const lane = float(instanceIndex).add(positionGeometry.y.mul(0.77)).div(strands)
  const wind = lane.mul(2 * Math.PI).add(a.mul(5)).sub(t.mul(1.83))
    .add(sin(a.mul(6).sub(t)).mul(twist)).add(kick.mul(1.8))
  const out = normal.mul(cos(wind)).add(binormal.mul(sin(wind)))
  const pulse = cos(a.mul(6).sub(current)).mul(0.5).add(0.5).pow(7)
  const flare = pulse.mul(charge).add(kick.mul(0.38))
  const size = width.mul(flare.add(0.54).add(sin(wind.mul(3).add(t)).mul(0.085)))
  const point = center.add(out.mul(size))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(point, 1)))

  const [shadow, base, gold, ice] = ink.ramps
  const eye = cameraViewMatrix.mul(vec4(out, 0)).xyz
  const shine = dot(eye, vec3(-0.35, 0.48, 0.8)).max(0).pow(9)
  const rim = eye.z.abs().oneMinus().max(0).pow(3)
  const paint = sin(lane.mul(4 * Math.PI).add(a.mul(3)).sub(t)).mul(0.5).add(0.5)
  const enamel = mix(base, gold, smoothstep(0.24, 0.88, paint))
  const tint = mix(shadow, enamel, eye.z.mul(0.56).add(0.44).clamp())
  const light = mix(tint, ice, rim.mul(0.76).max(pulse.mul(0.8))).add(shine.mul(0.91))
  const seam = varying(positionGeometry.y).abs()
  const streak = fract(varying(u).mul(42).sub(current.mul(0.43)).add(varying(lane).mul(3)))
  const glint = smoothstep(0.77, 0.98, streak).mul(spark).add(smoothstep(0.37, 0.5, seam).mul(0.26))
  mesh.material.fragmentNode = vec4(varying(light).add(ice.mul(glint)), 1)

  let budget = 0
  return {
    scene, camera, pixelSize: () => settings().resolution,
    resize(w, h, instances) {
      world.resize(w, h)
      budget = instances
    },
    update(dt, audio, view) {
      const s = settings()
      if (!world.update(dt, audio, view, s, preview())) return false
      const b = motion.bands
      const response = world.preference.matches ? 0.16 : 1
      strands.value = Math.min(s.strands, budget < 1200 ? 10 : budget < 3200 ? 16 : 30)
      mesh.geometry.instanceCount = strands.value
      t.value = motion.time
      turn.value += motion.step * 0.35 * s.spin / 100
      current.value += motion.step * (3.8 + b[2] * 4 + motion.flux * 3) * s.current / 100
      weave.value = s.weave / 100
      width.value = s.thickness / 100 * (1 + response * 0.29 * b[1])
      kick.value = motion.recoil
      breath.value = response * (b[0] * 0.32 + Math.sin(motion.time * 1.34) * 0.18)
      twist.value = 0.61 + response * (b[3] * 0.77 + motion.snap * 0.47)
      charge.value = 0.16 + response * (b[4] * 0.27 + motion.kick * 0.46)
      spark.value = 0.12 + response * (b[5] * 0.68 + motion.snap * 0.26)
      return true
    },
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}
