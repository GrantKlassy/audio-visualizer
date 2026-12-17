import {
  BufferAttribute, BufferGeometry, DataTexture, FloatType, Mesh, MeshBasicNodeMaterial, RedFormat,
} from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, cos, mix, positionGeometry, sin,
  smoothstep, textureLoad, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import type { Preset } from '../../graphics/preset'
import type { depthCharge } from '../retro/settings'
import { stage, type Palette } from '../retro/stage'
import { Lattice, side } from './lattice'

export const phosphors: Palette[] = [
  ['Bathysphere', 0x27109a, 0x164dff, 0x00f59b, 0xafffff],
  ['Blacklight', 0x170d71, 0x9135ff, 0x49d6ff, 0xfff0ff],
  ['Toxic bloom', 0x0e3778, 0x00a58b, 0xb3fb17, 0xfffbb8],
]

// One indexed batch. Tiny four-vertex instances are particularly expensive
// on the software fallback. Only the draw range changes with grid density.
function phosphorGrid() {
  const positions = new Float32Array(side * side * 12)
  const indices = new Uint16Array(side * side * 6)
  const corners = [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]
  const triangles = [0, 1, 2, 0, 2, 3]
  for (let i = 0; i < side * side; i++) {
    const j = 4 * i
    for (let k = 0; k < 4; k++) {
      const start = (j + k) * 3
      positions[start] = corners[2 * k]
      positions[start + 1] = corners[2 * k + 1]
      positions[start + 2] = i
    }
    for (let k = 0; k < 6; k++) indices[i * 6 + k] = j + triangles[k]
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  const mesh = new Mesh(geometry, new MeshBasicNodeMaterial())
  mesh.frustumCulled = false
  return mesh
}

export function createDepthCharge(settings: () => typeof depthCharge, preview: () => boolean): Preset {
  const world = stage(phosphors, 14.1, 0.51, 0.47, -0.78)
  const { camera, scene, motion, ink } = world
  const lattice = new Lattice()
  const data = new DataTexture(lattice.height, side, side, RedFormat, FloatType)
  data.needsUpdate = true
  const mesh = phosphorGrid()
  scene.add(mesh)
  const n = uniform(1), t = uniform(0), size = uniform(1), slam = uniform(0)
  const swell = uniform(1), chop = uniform(1), shear = uniform(0), shimmer = uniform(0)
  const id = positionGeometry.z
  const row = id.div(n).add(0.0001).floor()
  const uv = vec2(id.sub(row.mul(n)), row).div(n.sub(1))
  const pos = uv.sub(0.5).mul(2)
  const radius = pos.length()
  const pressure = textureLoad(data, uv.mul(side - 1).round()).x
  const swellX = sin(pos.x.mul(4.9).add(t.mul(1.87)).add(cos(pos.y.mul(4).add(t))))
  const swellY = cos(pos.y.mul(5.8).sub(t.mul(1.32)).add(pos.x.mul(1.98)))
  const wave = sin(radius.mul(11.4).sub(t.mul(3.3))).mul(0.44)
  const surface = swellX.add(swellY.mul(0.68)).add(wave).mul(swell)
    .add(sin(pos.x.mul(14).add(pos.y.mul(7)).sub(t.mul(4))).mul(chop))
  const jab = cos(radius.mul(7.7)).mul(slam)
  const height = surface.add(pressure).add(jab)
  const stretch = pressure.mul(0.22).add(jab.mul(0.55)).add(5.4)
  const xz = pos.mul(stretch).add(vec2(swellY, swellX).mul(shear))
  const point = vec3(xz.x, height, xz.y)
  const eye = cameraViewMatrix.mul(vec4(point, 1))
  // Screen-facing square phosphors have a real world size and depth.
  const light = height.mul(0.29).add(0.47).add(pressure.abs().mul(0.17))
    .add(shimmer.mul(sin(id.mul(7).add(t.mul(8))))).clamp().mul(12).round().div(12)
  const extent = size.mul(light.mul(0.052).add(0.072)).min(eye.z.negate().max(0))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(eye.add(vec4(positionGeometry.xy.mul(extent), 0, 0)))
  const [deep, blue, green, ice] = ink.ramps
  const shade = mix(deep, blue, smoothstep(0, 0.42, light))
  const tint = mix(mix(shade, green, smoothstep(0.4, 0.68, light)), ice, smoothstep(0.75, 1, light))
  const attenuation = smoothstep(6, 20, eye.z.negate()).mul(-0.54).add(1)
  mesh.material.fragmentNode = vec4(varying(tint.mul(attenuation)), 1)

  let budget = 0, angle = 0, active = 0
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
        angle += 2.4 + motion.bands[2]
        const x = Math.sin(angle) * 11, y = Math.cos(angle) * 13
        lattice.strike(32 + x, 32 + y, motion.strike * 3.9, 8.5 * s.radius / 100)
        lattice.strike(32 - x, 32 - y, -motion.strike * 2.7, 6.5 * s.radius / 100)
        active = world.preference.matches ? 1.9 : 6 * 100 / s.damping
      }
      if (active > 0) data.needsUpdate = true
      const b = motion.bands
      const still = world.preference.matches
      n.value = Math.min(s.density, budget < 1200 ? 35 : budget < 3200 ? 47 : side)
      mesh.geometry.setDrawRange(0, n.value ** 2 * 6)
      size.value = s.size / 100 * (1 + b[4] * 0.22 + motion.flux * 0.35)
      slam.value = motion.recoil * 1.34
      t.value = motion.time
      swell.value = s.swell / 100 * (0.72 + b[0] * 0.59 + b[2] * 0.3)
      chop.value = 0.075 + (b[3] * 0.3 + motion.snap * 0.27) * (still ? 0.2 : 1)
      shear.value = (b[1] * 0.46 + motion.flux * 0.26) * (still ? 0.2 : 1)
      shimmer.value = b[5] * 0.18
      return true
    },
    dispose() {
      data.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}
