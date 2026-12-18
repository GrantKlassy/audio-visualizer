import { DataTexture, FloatType, RedFormat } from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, cos, float, instanceIndex, mix, positionGeometry, sin,
  smoothstep, step, textureLoad, uniform, varying, vec2, vec4,
} from 'three/tsl'
import type { Preset } from '../../graphics/preset'
import type { depthCharge } from '../retro/settings'
import { sheet, stage, type Palette } from '../retro/stage'
import { Lattice, side } from './lattice'

export const phosphors: Palette[] = [
  ['Bathysphere', 0x13045d, 0x164bff, 0x00ffe4, 0xff3156],
  ['Blacklight', 0x200854, 0x8924ff, 0xff32ac, 0xffed56],
  ['Toxic bloom', 0x031e45, 0x00ab95, 0xcaff18, 0x22deff],
]

export function createDepthCharge(settings: () => typeof depthCharge, preview: () => boolean): Preset {
  const world = stage(phosphors, 11.45, 0.065)
  const { camera, scene, motion, ink } = world
  const lattice = new Lattice()
  const data = new DataTexture(lattice.height, side, side, RedFormat, FloatType)
  data.needsUpdate = true
  const mesh = sheet(4, 3)
  scene.add(mesh)
  const sectors = uniform(1), rings = uniform(1), t = uniform(0), slam = uniform(0)
  const swell = uniform(1), shear = uniform(0), shimmer = uniform(0), fracture = uniform(0)
  const id = float(instanceIndex)
  const row = id.div(sectors).add(0.0001).floor()
  const column = id.sub(row.mul(sectors))
  const depth = row.div(rings.sub(1))
  const x = positionGeometry.x.mul(2), y = positionGeometry.y.add(0.5)
  const ridge = x.abs().oneMinus()
  const wave = cos(depth.mul(4 * Math.PI).sub(t.mul(2.6)))
  const phase = column.mul(2 * Math.PI).div(sectors)
  const flute = sin(phase.mul(5).add(t).add(depth.mul(4)))
  const crest = wave.mul(0.65).add(flute.mul(0.35)).mul(swell)

  // Every vertex of a plate samples the same point on the membrane.
  // Pressure lifts the outer lip and separates neighboring plates.
  const address = vec2(cos(phase), sin(phase)).mul(depth.mul(26).add(5)).add(32)
  const pressure = textureLoad(data, address.round()).x.clamp(-2.5, 2.5)
  const impulse = pressure.mul(0.82).add(slam.mul(wave))
  const twist = sin(depth.mul(2 * Math.PI).sub(t.mul(1.3))).mul(0.58).add(t.mul(0.28))
  const angle = phase.add(twist).add(shear.mul(wave)).add(impulse.mul(0.22))
    .add(x.mul(Math.PI).div(sectors).mul(y.mul(-0.31).add(1.05)))
  const tooth = ridge.mul(0.45).add(y.mul(0.68)).mul(crest.mul(0.42).add(1).add(fracture))
  const radius = depth.mul(4.4).add(0.52).add(tooth).add(crest.mul(0.39))
    .add(impulse.mul(0.44)).add(slam.mul(0.82)).max(0.12)
  const xy = vec2(cos(angle), sin(angle)).mul(radius)
  const z = depth.oneMinus().pow(3).mul(-4.7).add(crest.mul(1.15)).add(impulse.mul(1.56))
    .add(ridge.mul(0.37)).sub(y.mul(0.42)).add(y.mul(impulse))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(xy, z, 1)))

  // Broken enamel, luminous leading edges and a hot band on the pressure front.
  const surface = varying(vec4(x, y, ridge, depth))
  const [deep, blue, cold, hot] = ink.ramps
  const heat = varying(crest.mul(0.43).add(pressure.abs().mul(0.65)).add(0.48)).clamp()
  const facet = step(0, surface.x).mul(0.46).add(0.54)
  const face = mix(deep, blue, heat.mul(0.82).add(0.18)).mul(facet)
  const lip = smoothstep(0.78, 1, surface.y)
  const light = mix(cold, hot, smoothstep(0.63, 0.72, heat.add(shimmer)))
  const line = step(surface.y, heat.mul(0.15).add(0.11))
  const edge = step(0.9, surface.z).mul(0.68).max(line)
  const trim = mix(cold, vec4(1).rgb, lip.mul(0.6))
  const tint = mix(mix(face, light, edge), trim, lip.mul(0.84))
  mesh.material.fragmentNode = vec4(tint.mul(surface.w.mul(-0.12).add(1)), 1)

  let budget = 0, strikeAngle = 0, active = 0
  return {
    scene, camera, pixelSize: () => settings().resolution,
    resize(w, h, instances) {
      world.resize(w, h)
      budget = instances
    },
    update(dt, audio, view) {
      const s = settings()
      if (!world.update(dt, audio, view, s, preview())) return false
      if (motion.reset || active > 0 && active <= motion.elapsed) {
        lattice.clear()
        data.needsUpdate = true
        active = 0
      }
      if (active > 0) {
        lattice.advance(motion.elapsed, s.tension, s.damping, s.resonance)
        active -= motion.elapsed
      }
      if (motion.strike) {
        strikeAngle += 2.4 + motion.bands[2]
        const x = Math.sin(strikeAngle) * 11, y = Math.cos(strikeAngle) * 13
        lattice.strike(32 + x, 32 + y, motion.strike * 3.9, 8.5 * s.radius / 100)
        lattice.strike(32 - x, 32 - y, -motion.strike * 2.7, 6.5 * s.radius / 100)
        active = world.preference.matches ? 1.9 : 6 * 100 / s.damping
      }
      if (active > 0) data.needsUpdate = true
      const b = motion.bands
      const still = world.preference.matches
      sectors.value = s.sectors
      rings.value = Math.min(s.rings, budget < 1200 ? 9 : 20)
      mesh.geometry.instanceCount = sectors.value * rings.value
      slam.value = motion.recoil
      t.value = motion.time
      swell.value = s.swell / 100 * (0.84 + b[0] * 0.46 + b[2] * 0.26)
      fracture.value = (b[3] * 0.52 + motion.snap * 0.4) * (still ? 0.2 : 1)
      shear.value = (b[1] * 0.48 + motion.flux * 0.26) * (still ? 0.2 : 1)
      shimmer.value = Math.max(b[4], b[5]) * 0.15
      return true
    },
    dispose() {
      data.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}
