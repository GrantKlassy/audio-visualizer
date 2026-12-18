import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, FloatType, Mesh, MeshBasicNodeMaterial,
  RedFormat, Vector4,
} from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, cos, cross, dFdx, dFdy, float, fract, fwidth, instanceIndex,
  mix, positionGeometry, sin, smoothstep, textureLoad, uniform, uniformArray, varying, vec2, vec3, vec4,
} from 'three/tsl'
import type { Preset } from '../../graphics/preset'
import type { depthCharge } from '../retro/settings'
import { sheet, stage, type Palette } from '../retro/stage'
import { Lattice, side } from './lattice'

export const tides: Palette[] = [
  ['Deep sea', 0x110442, 0x193cff, 0x00ffe1, 0xff6623],
  ['Lava flow', 0x220641, 0xb90942, 0xff551a, 0xffed87],
  ['Polar night', 0x0d0642, 0x4430ef, 0xd23aff, 0x51ffe8],
]

const span = 19, depth = 10
const bursts = 4, stripRows = 8, maxSpray = 2400

// Batch the small billboards into a single indexed mesh. The Z attribute
// is the particle number, so lowering density just shortens the draw range.
function sprayMesh() {
  const positions = new Float32Array(maxSpray * 12)
  const indices = new Uint16Array(maxSpray * 6)
  for (let i = 0; i < maxSpray; i++) {
    const j = i * 4
    for (let k = 0; k < 4; k++) {
      const at = (j + k) * 3
      positions[at] = (k & 1) - 0.5
      positions[at + 1] = (k >> 1) - 0.5
      positions[at + 2] = i
    }
    indices.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], i * 6)
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  const mesh = new Mesh(geometry, new MeshBasicNodeMaterial())
  mesh.frustumCulled = false
  return mesh
}

export function createDepthCharge(settings: () => typeof depthCharge, preview: () => boolean): Preset {
  const world = stage(tides, 11.4, 0.36, -0.08, 0.35)
  const { camera, scene, motion, ink } = world
  const lattice = new Lattice()
  const data = new DataTexture(lattice.height, side, side, RedFormat, FloatType)
  data.needsUpdate = true
  const sea = sheet(160, stripRows), spray = sprayMesh()
  scene.add(sea, spray)
  const [deep, blue, foam, gold] = ink.ramps
  const stretch = uniform(1), strips = uniform(1), t = uniform(0), slam = uniform(0)
  const swell = uniform(1), curl = uniform(1), chop = uniform(0), glint = uniform(0)

  // Broad, crossing swells run along the surface. Compress the leading
  // side of each wave until the crest breaks over its own shadow.
  const u = positionGeometry.x.add(0.5)
  // Submit nearby strips first so hidden waves can fail the depth test early.
  const v = float(instanceIndex).sub(positionGeometry.y).add(0.5).div(strips).oneMinus()
  const x = positionGeometry.x.mul(span), z = v.sub(0.5).mul(depth)
  const eddy = sin(z.mul(1.42).add(x.mul(0.5)).add(t.mul(1.3)))
  const a = x.mul(0.93).sub(t.mul(1.52)).add(z.mul(0.69)).add(eddy.mul(0.59))
  const b = x.mul(1.32).add(t.mul(1.16)).sub(z.mul(1.4)).sub(sin(a).mul(0.8))
  const swellA = cos(a).mul(0.5).add(0.5)
  const swellB = sin(b).mul(0.5).add(0.5)
  const rough = sin(a.mul(3).add(b.mul(1.7)).add(t.mul(1.93)))
  const height = swellA.pow(3).mul(2.48).add(swellB.pow(4).mul(1.52)).sub(0.79)
    .add(rough.mul(chop)).add(eddy.mul(0.27))

  // The sheet subdivides the spring grid along X. Interpolate explicitly
  // so the floating-point texture needs no optional filtering features.
  const grid = u.mul(side - 1), column = grid.floor().min(side - 2)
  const row = v.mul(side - 1).round()
  const left = textureLoad(data, vec2(column, row)).x
  const right = textureLoad(data, vec2(column.add(1), row)).x
  const pressure = mix(left, right, grid.sub(column)).clamp(-2.8, 4)
  const end = v.mul(2).sub(1).abs()
  const weight = smoothstep(0.48, 1, end).oneMinus()
  const surge = height.mul(swell).add(slam.mul(sin(b).mul(0.54).add(0.55))).mul(weight)
  const level = surge.add(pressure).sub(0.8)
  const y = level.mul(stretch).sub(smoothstep(0.81, 1, end).mul(2.5))
  const lean = sin(a).mul(-0.64).add(swellA.pow(5).mul(0.95)).sub(swellB.pow(3).mul(0.57))
  const point = vec3(x.add(lean.mul(curl).mul(weight)), y, z.add(eddy.mul(0.22)))
  const eye = cameraViewMatrix.mul(vec4(point, 1))
  sea.material.vertexNode = cameraProjectionMatrix.mul(eye)

  // Lines of light bend with the current and catch on the steep faces.
  // Fade the near and far edges into open water, including when orbiting.
  const view = varying(eye.xyz)
  const normal = cross(dFdx(view), dFdy(view)).normalize()
  const rim = normal.dot(view.normalize()).abs().oneMinus().clamp()
  const flow = varying(vec4(level, pressure, rough, eddy))
  const uv = varying(vec2(u, v))
  const border = uv.mul(2).sub(1).abs()
  const fade = smoothstep(0.67, 1, border.y).oneMinus().mul(smoothstep(0.76, 1, border.x).oneMinus())
  const line = uv.y.mul(61).add(flow.w.mul(0.8)).add(flow.z.mul(0.28)).add(t.mul(0.75))
  const dist = fract(line).sub(0.5).abs()
  const footprint = fwidth(line).clamp(0.02, 0.5)
  const thread = smoothstep(0, footprint.add(0.065), dist).oneMinus().mul(float(0.14).div(footprint.add(0.09)))
  const crest = smoothstep(-1.6, 1.7, flow.x)
  const heat = smoothstep(0.85, 1.75, flow.x.add(flow.y.abs().mul(1.4)).add(flow.z.mul(0.25)))
  const current = mix(deep, blue, crest).mul(crest.mul(0.84).add(0.27))
  const caustic = sin(flow.x.mul(8).sub(flow.w.mul(4)).sub(t.mul(3.1)).add(flow.z.mul(1.8)))
  const foamLine = caustic.abs().mul(-6).exp().mul(glint.add(0.34))
  const edge = rim.pow(3).mul(0.78).add(thread.mul(0.89)).add(foamLine.mul(crest))
  const light = mix(blue, foam, smoothstep(-1.1, 0.63, flow.x.add(flow.w.mul(0.32))))
  const water = current.add(light.mul(edge).mul(crest.add(0.44))).add(foam.mul(crest.pow(3)).mul(0.54))
  const flare = gold.mul(0.86).add(gold.add(0.36).mul(edge)).add(foamLine.mul(0.67))
  const color = mix(water, flare, heat)
  sea.material.fragmentNode = vec4(color.mul(fade), 1)

  // Interleave four independent launches so a quick second hit doesn't
  // recall the previous spray. Each entry stores world X/Z, age and force.
  const launches = Array.from({ length: bursts }, () => new Vector4(0, 0, 2, 0))
  const group = positionGeometry.z.toUint().mod(bursts + 2)
  const launch = uniformArray<'vec4'>(launches, 'vec4').element(group.mod(bursts))
  const id = positionGeometry.z.add(0.5)
  const seed = fract(id.mul(0.754878)), speed = fract(id.mul(0.56984))
  const angle = id.mul(2.39996)
  const direction = vec2(cos(angle), sin(angle))
  const droplet = float(group.lessThan(bursts))
  const age = launch.z
  const lift = speed.mul(7).add(7.5).mul(launch.w.sqrt())
  const drift = direction.mul(seed.mul(6).add(0.8)).mul(launch.w.sqrt())
  const flight = launch.xy.add(drift.mul(age.add(0.12)))
  const altitude = age.mul(lift.sub(age.mul(14))).add(0.67).mul(stretch)
  const shot = vec3(flight.x, altitude, flight.y)
  const life = fract(seed.add(t.mul(speed.mul(0.24).add(0.12))))
  const bubble = vec3(speed.sub(0.5).mul(span).add(sin(t.add(angle)).mul(0.45)),
    life.mul(6).sub(1).mul(stretch), fract(id.mul(0.31917)).sub(0.5).mul(depth))
  const burst = smoothstep(0.67, 1.17, age).oneMinus().mul(launch.w.min(1))
  const center = cameraViewMatrix.mul(vec4(mix(bubble, shot, droplet), 1))
  // Stretch falling droplets along their projected velocity. The separate
  // drifting particles stay round and keep moving between detonations.
  const velocity = vec3(drift.x, lift.sub(age.mul(28)).mul(stretch), drift.y)
  const streak = cameraViewMatrix.mul(vec4(velocity, 0)).xy
  const extent = speed.pow(4).mul(0.18).add(0.076).mul(burst.mul(droplet).add(1))
  const quad = positionGeometry.xy
  const length = streak.length().max(0.001)
  const stretchAlong = quad.dot(streak).div(length).mul(burst).mul(droplet).mul(0.01)
  const offset = quad.mul(extent).add(streak.mul(stretchAlong)).mul(smoothstep(0, 0.6, center.z.negate()))
  spray.material.vertexNode = cameraProjectionMatrix.mul(center.add(vec4(offset, 0, 0)))
  const q = varying(quad.mul(2))
  const r2 = q.dot(q)
  const spot = r2.mul(-25).exp().mul(2).add(r2.mul(-4).exp().mul(0.32))
  const strength = mix(sin(life.mul(Math.PI)).mul(glint.add(0.53)), burst.mul(1.26), droplet)
  const tint = mix(foam, gold, smoothstep(0.27, 0.72, seed).max(droplet))
  spray.material.fragmentNode = vec4(varying(tint.add(0.13).mul(strength)).mul(spot), 1)
  spray.material.transparent = true
  spray.material.depthWrite = false
  spray.material.blending = AdditiveBlending

  let budget = 0, strikeAngle = 0, active = 0, next = 0
  return {
    scene, camera, pixelSize: () => settings().resolution,
    resize(w, h, instances) {
      world.resize(w, h)
      budget = instances
      stretch.value = Math.min(1.45, Math.max(1, (h / w) ** 0.5))
    },
    update(dt, audio, view) {
      const s = settings()
      if (!world.update(dt, audio, view, s, preview())) return false
      for (let i = 0; i < bursts; i++) {
        const drop = launches[i]
        drop.z = motion.reset ? 2 : Math.min(2, drop.z + motion.elapsed)
      }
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
        const x = Math.sin(strikeAngle) * 13, z = Math.cos(strikeAngle) * 6
        const middle = (side - 1) / 2
        lattice.strike(middle + x, middle + z, motion.strike * 4.8, 7 * s.radius / 100)
        launches[next].set(x * span / (side - 1), z * depth / (side - 1), 0, motion.strike)
        next = (next + 1) % bursts
        active = world.preference.matches ? 1.9 : 6 * 100 / s.damping
      }
      if (active > 0) data.needsUpdate = true
      const b = motion.bands
      const response = world.preference.matches ? 0.14 : 1
      // Each strip shares vertices internally. At minimum quality skip
      // every other lattice row without changing the wave simulation.
      strips.value = sea.geometry.instanceCount = (side - 1) / stripRows / (budget < 1200 ? 2 : 1)
      const drops = Math.round(Math.min(maxSpray / 2, budget * 0.45) * s.spray / 100)
      spray.geometry.setDrawRange(0, drops * 6)
      spray.visible = drops > 0
      slam.value = motion.recoil
      t.value = motion.time
      swell.value = s.swell / 100 * (0.91 + response * (b[0] * 0.43 + b[1] * 0.2))
      curl.value = s.curl / 100 * (0.75 + response * (b[2] * 0.35 + b[3] * 0.44))
      chop.value = 0.13 + response * (b[4] * 0.14 + motion.snap * 0.17)
      glint.value = response * (b[5] * 0.34 + motion.flux * 0.14)
      return true
    },
    dispose() {
      data.dispose()
      sea.geometry.dispose()
      sea.material.dispose()
      spray.geometry.dispose()
      spray.material.dispose()
    },
  }
}
