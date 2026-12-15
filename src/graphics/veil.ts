import {
  AdditiveBlending, BufferAttribute, BufferGeometry, LineBasicNodeMaterial, LineSegments, OrthographicCamera,
  Mesh, MeshBasicNodeMaterial, Scene, Vector2, Vector4,
} from 'three/webgpu'
import {
  attribute, cos, dot, exp, float, mix, positionGeometry, sin, smoothstep, step,
  uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { Metric } from '../audio/metrics'
import type { Preset } from './preset'

const count = 114_000

// Indexed quads batch much better than thousands of tiny instances on
// software backends. Pack corner and seed data once. A shorter draw range
// keeps the same statistical distribution when the frame budget drops.
function layer(size: number, dust = false) {
  let state = 123456
  function random() {
    state = Math.imul(1664525, state) + 1013904223 | 0
    return (state >>> 0) / 4294967296
  }
  const geometry = new BufferGeometry()
  const coords = new Int8Array(size * 16)
  const data = new Uint16Array(size * 16)
  const indices = new Uint32Array(size * 6)
  const corners = [-127, 127, 0, 0, 127, 127, 0, 0, -127, -127, 0, 0, 127, -127, 0, 0]
  const order = [0, 2, 1, 2, 3, 1]
  for (let i = 0; i < size; i++) {
    const v = random() * 2 - 1
    const strand = random() < 0.32
    const angle = random()
    const path = dust || !strand ? v : Math.round(v * 14) / 14
    const spread = dust ? random() : (random() - 0.5) * (strand ? 0.002 : 0.024 + 1.1 * random() ** 7)
    const intensity = random()
    coords.set(corners, i * 16)
    for (let j = i * 16; j < i * 16 + 16; j += 4) {
      data[j] = angle * 65535
      data[j + 1] = (path + 1) * 32767.5
      data[j + 2] = (spread + 1) * 32767.5
      data[j + 3] = intensity * 65535
    }
    for (let j = 0; j < 6; j++) indices[i * 6 + j] = order[j] + 4 * i
  }
  geometry.setAttribute('position', new BufferAttribute(coords, 4, true))
  geometry.setAttribute('seed', new BufferAttribute(data, 4, true))
  geometry.setIndex(new BufferAttribute(indices, 1))
  const material = new MeshBasicNodeMaterial({
    transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

// Use the very same displacement graph for faint strands and the dust on them.
function filaments() {
  const paths = 58, segments = 420
  const geometry = new BufferGeometry()
  const data = new Float32Array(paths * segments * 4)
  const indices = new Uint16Array(paths * segments * 2)
  for (let i = 0; i < paths * segments; i++) {
    const path = Math.floor(i / segments)
    data[i * 4] = (i % segments) / segments
    data[i * 4 + 1] = path / paths + Math.sin(path * 23) * 0.016
    data[i * 4 + 2] = 0.5
    data[i * 4 + 3] = Math.cos(path * 45) * 0.5 + 0.5
    indices[2 * i] = i
    indices[2 * i + 1] = (i + 1) % segments ? i + 1 : i + 1 - segments
  }
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.setAttribute('seed', new BufferAttribute(data, 4))
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(paths * segments * 3), 3))
  const material = new LineBasicNodeMaterial({
    transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false,
  })
  const lines = new LineSegments(geometry, material)
  lines.frustumCulled = false
  return lines
}

export function createVeil(): Preset {
  const scene = new Scene()
  const camera = new OrthographicCamera()
  const time = uniform(0)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const flow = uniform(0)
  const bands = uniform(new Vector4())
  const power = uniform(0)
  const portrait = uniform(0)
  const tilt = uniform(new Vector2())
  const scale = uniform(new Vector2())
  const pixel = uniform(new Vector2())
  const gain = uniform(1)
  const bass = bands.x, mid = bands.y, high = bands.z, hit = bands.w
  const corner = positionGeometry.xy
  const radiusSq = dot(corner, corner)
  const packed = attribute('seed', 'vec4')
  const seed = vec4(packed.x.mul(Math.PI * 2), packed.yz.mul(2).sub(1), packed.w)
  const particle = layer(count)
  const spark = seed.w
  const v = seed.y
  const fog = step(0.983, spark)
  const bright = smoothstep(0.82, 0.983, spark).mul(fog.oneMinus())
  // Advect each ribbon at a different speed through a time-varying 3D field.
  const a = seed.x.add(flow.mul(v.mul(0.035).add(0.14)))
  const drift = time.mul(0.23)
  const broad = sin(a.mul(3).add(drift).add(v.mul(1.6)))
  const wave = sin(a.mul(2).sub(drift.mul(1.4)).add(v.mul(2.3)))
  const ridge = sin(a.mul(5).sub(drift).add(v.mul(3)).add(wave))
  const ripple = sin(a.mul(11).add(v.mul(6)).sub(flow).add(broad.mul(3)))
  const twist = a.mul(2).add(sin(drift).mul(0.8)).add(v.mul(1.65)).add(0.5)
  const scatter = seed.z.mul(high.mul(0.7).add(hit.mul(0.42)).add(1))
  const bend = broad.mul(0.1).add(wave.mul(0.13)).add(ridge.mul(mid.mul(0.09).add(0.042)))
  const detail = ripple.mul(mid.mul(0.05).add(0.014))
  const radius = float(0.91).add(v.mul(0.30)).add(cos(twist).mul(0.145))
    .add(bend).add(detail).add(scatter).add(bass.mul(0.105)).add(hit.mul(0.075))
  const x = radius.mul(cos(a))
  const y = radius.mul(sin(a))
  const z = sin(twist).mul(0.24).add(broad.mul(0.15)).add(wave.mul(0.14))
    .add(v.mul(0.12)).add(detail).add(scatter.mul(sin(seed.x.mul(221))))
    .add(bass.mul(wave).mul(0.17))
  // Rotate the sheet in 3D, then project with perspective. Expand billboards in
  // screen space so highlights stay legible at different backing resolutions.
  const pitch = time.mul(0.15).sin().mul(0.10).add(1.015).add(tilt.y)
  const py = y.mul(cos(pitch)).add(z.mul(sin(pitch)))
  const depth = y.mul(sin(pitch)).negate().add(z.mul(cos(pitch)))
  const roll = sin(time.mul(0.105)).mul(0.095).add(0.255).add(tilt.x).add(portrait.mul(0.76))
  const projected = vec2(x.mul(cos(roll)).sub(py.mul(sin(roll))), py.mul(cos(roll)).add(x.mul(sin(roll))))
  const perspective = float(1).div(depth.mul(-0.18).add(1))
  const center = projected.mul(scale).mul(perspective)
  const diameter = float(1.45).add(spark.mul(0.88)).add(bright.pow(5).mul(2.7)).add(high.mul(bright).mul(2.3))
  const size = mix(diameter, float(110), fog).mul(perspective)
  particle.material.vertexNode = vec4(center.add(corner.mul(pixel).mul(size)), 0, 1)

  // Display-referred radiance for direct additive compositing. Tiny hot cores
  // sit over a much smaller population of wide, low-intensity halos.
  const hue = x.mul(0.51).add(py.mul(0.19)).add(broad.mul(0.08))
  const rose = mix(vec3(1, 0.065, 0.33), vec3(1, 0.24, 0.08), smoothstep(0.3, 1, wave))
  const purple = mix(vec3(0.87, 0.04, 0.75), vec3(0.36, 0.14, 1), smoothstep(-0.35, 0.22, hue))
  const aqua = mix(vec3(0.06, 0.33, 1), vec3(0.04, 0.93, 1), smoothstep(0.20, 0.67, hue.add(wave.mul(0.15))))
  const palette = mix(mix(rose, purple, smoothstep(-0.56, -0.13, hue)), aqua, smoothstep(0.04, 0.32, hue))
  const glint = bright.pow(6).mul(0.65).add(high.mul(bright).mul(0.34))
  const color = mix(palette, vec3(1, 0.85, 1), glint)
  const light = depth.mul(0.24).add(1.15).mul(ridge.mul(0.27).add(0.8))
    .mul(power.mul(0.4).add(hit.mul(0.56)).add(1)).mul(gain)
  const opacity = mix(spark.mul(0.39).add(0.17).add(bright.mul(0.47)), float(0.068), fog)
  const tint = varying(color.mul(light).mul(opacity))
  const alpha = exp(radiusSq.mul(varying(fog).mul(-3).sub(3))).mul(smoothstep(0.72, 1, radiusSq).oneMinus())
  particle.material.fragmentNode = vec4(tint, alpha)

  const lines = filaments()
  const fade = sin(a.mul(3).add(spark.mul(8)).sub(flow)).mul(0.43).add(0.57)
  lines.material.vertexNode = vec4(center, 0, 1)
  lines.material.fragmentNode = vec4(varying(palette.mul(light).mul(fade).mul(spark.pow(6).mul(0.25).add(0.083))), 1)

  const stars = layer(5100, true)
  const theta = seed.x.add(time.mul(seed.z.mul(0.009).add(0.003)))
  const field = vec2(cos(theta), sin(theta)).mul(v.add(1.25)).mul(1.32)
  const pointSize = spark.pow(14).mul(5.8).add(1.86).mul(high.mul(0.55).add(1))
  stars.material.vertexNode = vec4(field.mul(scale).add(corner.mul(pixel).mul(pointSize)), 0.1, 1)
  const starColor = mix(vec3(1, 0.22, 0.47), vec3(0.15, 0.46, 1), smoothstep(-0.7, 0.7, field.x.add(seed.z).sub(0.5)))
  const twinkle = sin(seed.x.mul(80).add(time)).mul(0.2).add(0.68)
  stars.material.fragmentNode = vec4(varying(starColor.mul(seed.z.mul(0.91)).mul(twinkle)), exp(radiusSq.mul(-4)))
  scene.add(stars, lines, particle)

  return {
    scene, camera,
    resize(width, height, density) {
      portrait.value = Math.min(1, Math.max(0, (height / width - 1) * 1.4))
      const span = Math.min(width * (0.59 + portrait.value * 0.17), height * 0.742)
      scale.value.set(span / width, span / height)
      const magnify = Math.max(0.78, span / 890)
      pixel.value.set(magnify / width, magnify / height)
      particle.geometry.setDrawRange(0, Math.round(count * density) * 6)
      gain.value = Math.min(2, 1 / density ** 0.75) * Math.min(1, (span / 710) ** 1.6)
    },
    update(dt, f, sensitivity, x, y) {
      bands.value.set(
        Math.min(f[Metric.bass] * sensitivity, 1.4),
        Math.min(f[Metric.mid] * sensitivity, 1.4),
        Math.min(f[Metric.treble] * sensitivity, 1.4),
        Math.min(f[Metric.transient] * sensitivity, 1.4),
      )
      power.value = Math.min(f[Metric.amplitude] * sensitivity, 1.4)
      if (motion.matches) dt *= 0.28
      time.value += dt
      flow.value += dt * (1 + bands.value.y * 2.2 + power.value * 1.1)
      const ease = 1 - Math.exp(-dt * 3)
      tilt.value.x += (x * 0.12 - tilt.value.x) * ease
      tilt.value.y += (y * 0.18 - tilt.value.y) * ease
    },
    dispose() {
      for (const layer of [particle, stars, lines]) {
        layer.material.dispose()
        layer.geometry.dispose()
      }
    },
  }
}
