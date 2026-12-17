import {
  cameraProjectionMatrix, cameraViewMatrix, cos, Discard, float, Fn, fract, instanceIndex, mix,
  positionGeometry, sin, smoothstep, step, uniform, varying, vec2, vec4,
} from 'three/tsl'
import type { Preset } from '../../graphics/preset'
import type { parallax } from '../retro/settings'
import { sheet, stage, type Palette } from '../retro/stage'

export const mirrors: Palette[] = [
  ['Geiger counter', 0x120039, 0x8d11ff, 0x92ff06, 0x2bffff],
  ['Solar negative', 0x031871, 0x00a5fd, 0xff3da0, 0xffed53],
  ['Fruit machine', 0x2c0065, 0xc02aff, 0x00ffc3, 0xe0ff35],
]

export function createParallax(settings: () => typeof parallax, preview: () => boolean): Preset {
  const world = stage(mirrors, 8)
  const { motion, ink, scene, camera } = world
  const mesh = sheet(12, 4)
  scene.add(mesh)
  const order = uniform(6), layers = uniform(1), t = uniform(0), slide = uniform(0)
  const kick = uniform(0), fold = uniform(1), twist = uniform(1), aperture = uniform(1)
  const turn = uniform(0), stripes = uniform(1)
  const seam = uniform(0), pitch = uniform(0), facets = uniform(0), skew = uniform(0)

  // Opposing halves of each shutter meet at the mirror line. The blades
  // fold through each other's planes and exchange inside and outside.
  const id = float(instanceIndex)
  const level = id.div(order).add(0.0001).floor()
  const sector = id.sub(level.mul(order))
  const layer = level.add(slide)
  const depth = layer.div(layers)
  // Open the near shutter all the way before recycling it at the far end.
  const exit = smoothstep(0, 0.84, layer).oneMinus()
  const x = positionGeometry.x.mul(2), u = x.abs(), v = positionGeometry.y.add(0.5)
  const zig = u.mul(2).sub(1).abs()
  const phase = layer.mul(0.93).sub(t.mul(1.51))
  const tilt = sin(phase.add(pitch)).mul(fold)
  const flute = cos(layer.mul(1.77).add(t.mul(0.83)))
  const stagger = sin(phase.mul(0.57).add(skew))
  const delta = twist.mul(layer.mul(0.29).add(stagger.mul(0.73))).add(turn)
  const angle = sector.mul(2).add(x.mul(v.mul(-0.23).add(1))).mul(Math.PI).div(order)
    .add(delta).add(kick.mul(flute).mul(0.71)).add(tilt.mul(v).mul(0.21))
  const cut = zig.mul(tilt).mul(0.93).add(u.mul(stagger).mul(0.68))
  const inner = cut.add(flute.mul(0.44)).add(aperture.mul(1.98)).add(kick.mul(stagger).mul(1.42))
  const radius = inner.add(exit.mul(9)).add(v.mul(2.58)).add(v.mul(zig).mul(0.85)).max(0.035)
  const xy = vec2(cos(angle), sin(angle)).mul(radius)
  const z = depth.mul(-19).add(4.25).add(v.mul(tilt).mul(2.8)).add(zig.mul(flute).mul(0.96))
    .add(kick.mul(1.85).mul(u.mul(2).sub(1)))
  const eye = cameraViewMatrix.mul(vec4(xy, z, 1))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(eye)

  // A few discrete ink bands bend around a diamond-shaped negative space.
  const surface = varying(vec4(u, v, tilt, depth))
  const a = surface.x, b = surface.y
  const ridge = a.mul(2).sub(1).abs()
  const bevel = b.mul(2).sub(1).abs()
  const inset = ridge.add(bevel.mul(1.15)).add(surface.z.mul(0.35)).sub(seam)
  const grid = fract(inset.mul(stripes).add(b.mul(facets)).sub(t.mul(0.39)))
  const silver = step(0.86, grid)
  const edge = step(b, 0.042).max(step(0.97, b)).max(step(inset, 0.55))
  const wave = varying(flute).add(a.mul(1.35)).sub(b.mul(1.77)).add(surface.z)
  const [dark, violet, acid, cyan] = ink.ramps
  const block = mix(dark, violet, smoothstep(-1.1, 1.6, wave).mul(5).floor().div(5))
  const trim = mix(acid, cyan, step(0.32, wave))
  const bright = mix(block, trim, edge.max(silver.mul(0.62)))
  const band = step(0.31, grid).mul(0.94).add(0.06).max(edge)
  const facet = varying(zig.mul(0.55).add(v.mul(0.45))).mul(4).floor().mul(0.16).add(0.47)
  const ends = smoothstep(0.78, 1, surface.w).oneMinus().mul(varying(exit.oneMinus()))
  mesh.material.fragmentNode = Fn(() => {
    Discard(inset.lessThan(0.47))
    return vec4(bright.mul(band).mul(ends).mul(facet.max(edge)), 1)
  })()

  let travel = 0, bias = 0, budget = 0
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
      const response = world.preference.matches ? 0.18 : 1
      if (motion.strike) bias = (bias + motion.strike * 0.87) % (Math.PI * 2)
      travel += motion.step * (0.67 + b[2] + motion.kick * 2) * s.travel / 100
      order.value = s.symmetry
      layers.value = Math.min(s.layers, budget < 1200 ? 8 : 18)
      mesh.geometry.instanceCount = order.value * layers.value
      t.value = motion.time
      turn.value += motion.step * 0.31 * s.spin / 100
      stripes.value = s.stripes * 1.62 / 100
      slide.value = (1 - travel % 1) % 1
      fold.value = s.fold / 100 * (1 + response * (b[3] * 0.74 + motion.snap * 0.35))
      twist.value = s.twist / 100 * (1 + response * (b[2] * 0.39 + b[4] * 0.26))
      kick.value = motion.recoil
      aperture.value = s.aperture / 100 * (1 - response * (b[0] * 0.34 + motion.kick * 0.15))
      seam.value = response * (motion.flux * 0.34 + b[5] * 0.38)
      pitch.value = bias + response * b[1] * 1.4
      facets.value = 0.26 + b[5] * 1.65
      skew.value = Math.sin(motion.time * 0.27) * 1.9 + motion.sustained * 2.6
      return true
    },
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}
