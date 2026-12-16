import {
  CustomBlending, type DataTexture, DoubleSide, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial,
  type Node, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry,
} from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, cos, cross, dFdx, dFdy, float, fract, fwidth,
  instanceIndex, mix, positionGeometry, sin, smoothstep, texture, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { waveBins } from '../../audio/metrics'
import { rows, width } from './history'
import type { Score } from './score'

type Scalar = Node<'float'>
const tau = Math.PI * 2

// A single polar sheet folds back on itself. Depth is also time. The
// short front lip, long wake and billboards all use this same mapping.
function surface(s: Score, data: DataTexture, u: Scalar, v: Scalar) {
  const { time: t, phase, petals, next, blend, kick, beat, sustained, dive } = s
  const age = v.mul(rows - 2)
  const row = age.sub(phase).max(0).add(age.div(phase.max(0.01)).min(1)).add(0.5).div(rows)
  const lo = texture(data, vec2(0.5 / width, row), 0)
  const hi = texture(data, vec2(1.5 / width, row), 0)
  const scan = fract(u.mul(3)).sub(0.5).abs().mul(2 * (waveBins - 1)).add(2.5).div(width)
  const trace = texture(data, vec2(scan, row), 0).x.mul(255 / 127).sub(1)
  const a = u.mul(tau)
  const fall = v.mul(-4.2).exp()
  const ripple = sin(a.mul(3).add(v.mul(14)).sub(t.mul(0.83)))
  const spiral = v.mul(s.twist).add(fall.oneMinus().mul(1.3)).add(t.mul(0.21))
  const petal = a.mul(petals).add(ripple.mul(0.38)).sub(t.mul(0.31))
  const other = a.mul(next).add(ripple.mul(0.38)).sub(t.mul(0.31))
  const crest = mix(cos(petal), cos(other), blend)
  const slope = mix(sin(petal), sin(other), blend)
  const lobe = crest.mul(0.5).add(0.5)
  const vane = sin(a.mul(11).add(v.mul(19)).add(t.mul(0.71)).add(slope.mul(1.7)))
  const heave = sin(v.mul(26).sub(t.mul(1.62)).add(ripple.mul(0.77)))
  const fold = slope.mul(lo.z.mul(0.38).add(0.68)).add(ripple.mul(0.21))
  const angle = a.add(spiral).add(kick.mul(slope).mul(0.12)).add(fold.mul(0.36)).add(crest.mul(0.23)).add(heave.mul(0.13))
  const axis = vec2(cos(angle), sin(angle))
  const bend = vec2(sin(v.mul(7).sub(t.mul(0.47))), cos(v.mul(5).add(t.mul(0.32))))
    .mul(fall.oneMinus()).mul(lo.x.mul(s.weight).mul(0.48).add(0.7))
  const ribs = vane.mul(lo.w.mul(0.24).add(0.13)).add(hi.x.mul(0.11).mul(sin(a.mul(29).add(t.mul(3)))))
  const bass = lo.y.mul(0.41).add(lo.x.mul(0.35)).mul(s.weight)
  // The leading edge punches out on the first frame. A second, narrower
  // ridge races down the tube from the currently visible section.
  const front = s.waveAge.mul(1.65).add(dive.mul(0.32))
  const wave = band(v.sub(front), 34).mul(s.shock)
  const spread = fall.mul(0.62).add(0.38)
  // Over minutes the same folds lengthen into slender fins or flatten
  // into a broad funnel, independently of the changing radial symmetry.
  const open = s.open
  const fin = mix(lobe.mul(lobe), lobe.pow(5), open)
  const radius = fin.mul(sustained.mul(0.48).add(open.mul(0.94)).add(2.27)).add(1.37)
    .add(heave.mul(0.48)).add(ripple.mul(0.29)).add(ribs).add(bass).add(hi.z.mul(0.23))
    .add(trace.mul(0.06).mul(fall)).mul(spread)
    .add(v.mul(1.25)).add(dive.mul(0.92)).add(beat.mul(0.12))
    .mul(kick.mul(0.245).add(1)).add(wave.mul(0.42))
  const depth = fold.mul(1.42).add(heave.mul(0.45)).add(vane.mul(0.17)).mul(spread).sub(v.mul(21)).add(kick.mul(0.42)).add(wave.mul(0.35))
  const point = vec3(axis.mul(radius).add(bend), depth)
  return { point, axis, lobe, slope, vane, heave, hi, lo, trace, scan, angle, wave }
}

// Emit light while absorbing some of the folds behind it. Grid indices
// traverse the history from oldest to newest in a single draw.
function luminous() {
  const material = new MeshBasicNodeMaterial()
  material.side = DoubleSide
  material.forceSinglePass = true
  material.transparent = true
  material.depthWrite = false
  material.blending = CustomBlending
  material.blendSrc = OneFactor
  material.blendDst = OneMinusSrcAlphaFactor
  return material
}

function band(distance: Scalar, scale: number) {
  return distance.abs().mul(-scale).exp()
}

export function veil(s: Score, data: DataTexture) {
  const mesh = new Mesh(new PlaneGeometry(1, 1, 352, 128), luminous())
  mesh.material.depthWrite = true
  mesh.renderOrder = 1
  mesh.frustumCulled = false
  const u = positionGeometry.x.add(0.5), v = positionGeometry.y.add(0.5)
  const { point, lobe, slope, vane, heave, hi, lo, wave } = surface(s, data, u, v)
  const camera = cameraViewMatrix.mul(vec4(point, 1))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(camera)
  const uv = varying(vec2(u, v))
  const info = varying(vec4(lobe, slope, vane, heave))
  const audio = varying(hi)
  const mids = varying(lo.w)
  const age = uv.y
  const [shade, silk, edge, flame, gold] = s.colors
  const turn = uv.x.mul(tau)
  const distance = varying(camera.z.negate())
  const fade = smoothstep(0.1, 1.75, distance).mul(smoothstep(0.58, 1, age).oneMinus())
  const facing = info.y.mul(0.5).add(0.5)
  const waves = age.mul(32).sub(s.time.mul(1.37)).add(info.w.mul(1.4)).add(info.z.mul(0.64))
  const eye = varying(camera.xyz)
  const normal = cross(dFdx(eye), dFdy(eye)).normalize()
  const rim = normal.dot(eye.normalize()).abs().oneMinus()
  const line = age.mul(78).sub(s.time.mul(1.6)).add(info.x.mul(0.52)).add(info.z.mul(0.12))
  const dist = fract(line).sub(0.5).abs()
  const aa = fwidth(line).clamp(0.005, 0.5)
  const ribs = smoothstep(0, aa.mul(0.8).add(0.04), dist).oneMinus().mul(float(0.082).div(aa.add(0.062)))
  const glint = band(sin(waves), 5)
  const vein = band(info.y.add(0.21).add(info.z.mul(0.31)), 14)
  const inner = smoothstep(0.055, 0.24, age).mul(smoothstep(0.35, 0.65, age).oneMinus())
  const iridescence = sin(turn.mul(8).add(info.z.mul(3.5)).add(waves).add(rim.mul(1.7)))
  const hot = inner.sub(iridescence.mul(0.21)).add(info.y.mul(0.31)).clamp()
  const hue = mix(silk, flame, hot)
  const fire = mix(edge, gold, hot)
  const stria = sin(turn.mul(146).add(info.z.mul(5)).add(waves)).mul(0.5).add(0.5)
  const satin = smoothstep(-0.8, 1, iridescence)
  const density = satin.mul(0.12).add(stria.mul(mids.mul(0.085).add(0.055)))
  const power = audio.z.mul(0.43).add(audio.w.mul(0.34)).add(s.beat.mul(0.26)).add(s.energy.mul(0.17)).add(0.81)
  const discharge = audio.z.mul(audio.z).mul(0.24).mul(age.oneMinus()).add(varying(wave).mul(0.46))
  const gleam = rim.mul(rim).mul(0.56).add(vein.mul(0.39)).add(ribs.mul(0.36))
  const light = density.add(glint.mul(0.26)).add(gleam)
  const tint = mix(shade, hue, facing.mul(0.5).add(satin.mul(0.46))).mul(light)
    .add(fire.mul(gleam.mul(glint.mul(0.67).add(0.31)).add(discharge)))
    .add(hue.mul(band(sin(age.mul(69).sub(s.time.mul(2.4)).add(info.w.mul(0.29))), 10)).mul(0.42))
  mesh.material.fragmentNode = vec4(tint.mul(power).mul(fade), fade.mul(density.add(0.26)))
  return mesh
}

export function filament(s: Score, data: DataTexture) {
  const mesh = copies(640)
  mesh.renderOrder = 2
  const u = positionGeometry.x.add(0.5), side = positionGeometry.y.mul(2)
  // Draw the front and a few echoes at distinct depths. During a dive
  // a live copy travels ahead of the lens so attacks remain visible.
  const layer = float(instanceIndex)
  const age = layer.mul(layer).mul(0.038).add(layer.mul(0.041)).add(s.dive.mul(0.34))
  const { point, axis, slope, vane, trace, scan, hi } = surface(s, data, u, age)
  const pulse = s.beat.add(s.flux.mul(0.52))
  const current = sin(u.mul(tau * 41).add(s.time.mul(3)).add(vane.mul(3)))
  const live = texture(data, vec2(scan, 0.5 / rows), 0)
  const signal = mix(trace, live.x.mul(255 / 127).sub(1), s.dive.mul(layer.oneMinus().max(0)))
  const wave = signal.mul(s.waveform).mul(0.21).add(current.mul(hi.y.mul(0.064).add(0.018)))
  const p = point.add(vec3(axis.mul(wave.add(side.mul(0.36))), 0.17))
  const camera = cameraViewMatrix.mul(vec4(p, 1))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(camera)
  const [, silk, edge, flame, gold] = s.colors
  const lit = varying(slope.mul(0.5).add(0.5))
  const tone = mix(mix(flame, silk, lit), edge, varying(vane.mul(0.36).add(0.54)))
  const d = varying(side)
  // Keep a narrow core legible when looking along a fold.
  const footprint = fwidth(d).clamp(0.012, 0.35)
  const core = d.abs().negate().div(footprint.mul(0.42).add(0.018)).exp().mul(1.34)
  const glow = band(d, 7).mul(0.87).add(band(d, 3).mul(0.26))
  const echo = band(d.add(0.34).add(varying(wave)), 77)
  const color = tone.mul(glow).mul(s.glow).add(tone.add(0.48).mul(core)).add(gold.mul(echo.mul(0.8)))
  const fade = smoothstep(0.2, 2, varying(camera.z.negate()))
    .mul(varying(layer.mul(-0.94).exp()))
  mesh.material.fragmentNode = vec4(color.mul(pulse.mul(0.75).add(1)).mul(fade), core.mul(0.37).mul(fade))
  return mesh
}

function copies(segments: number) {
  const strip = new PlaneGeometry(1, 1, segments, 1)
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(strip.index)
  geometry.setAttribute('position', strip.getAttribute('position'))
  const mesh = new Mesh(geometry, luminous())
  mesh.frustumCulled = false
  return mesh
}

// Sheets of hair-fine currents combed out from the lip. Adjacent strands
// share curvature, then separate and corkscrew away from their attachment.
export function streamers(s: Score, data: DataTexture) {
  const mesh = copies(80)
  const id = float(instanceIndex)
  const u = fract(id.mul(0.618034))
  const x = positionGeometry.x.add(0.5), side = positionGeometry.y.mul(2)
  const { point, angle, lobe, slope, hi } = surface(s, data, u, float(0))
  const t = s.time
  const seed = u.mul(tau)
  const bend = sin(seed.mul(3).sub(t.mul(0.78)))
  const arc = x.mul(slope.mul(0.85).add(1.02)).add(x.mul(x).mul(bend).mul(1.3))
  const ring = seed.mul(13).add(x.mul(10)).sub(t.mul(1.6))
  const a = angle.add(arc).add(sin(ring).mul(x).mul(0.2))
  const direction = vec2(cos(a), sin(a))
  const height = cos(ring).mul(1.2).add(bend.mul(2.4)).sub(2.45)
  const size = lobe.mul(3.4).add(3.5).add(s.sustained.mul(2.15))
  const width = x.mul(0.38).add(0.12)
  const p = vec3(direction.mul(point.xy.length().add(x.mul(size))).add(
    vec2(direction.y, direction.x.negate()).mul(side).mul(width)), point.z.add(x.mul(height)))
  const camera = cameraViewMatrix.mul(vec4(p, 1))
  mesh.material.vertexNode = cameraProjectionMatrix.mul(camera)
  const [shade, silk, edge, flame, gold] = s.colors
  const strand = varying(vec4(side, x, slope, seed))
  const charge = varying(hi.y.add(hi.x.mul(0.52)))
  const q = strand.y, d = strand.x
  const flow = q.mul(17).sub(t.mul(3)).add(strand.w.mul(11))
  const pulse = sin(flow).mul(0.5).add(0.5)
  const light = band(d, 4).mul(0.36).add(band(d, 26).mul(0.84))
  const echo = band(d.add(sin(flow.mul(0.52)).mul(0.43)), 62).mul(0.39)
  const haze = band(d, 2.2).mul(0.08)
  const tip = mix(silk, flame, smoothstep(-0.3, 0.94, strand.z))
  const color = mix(tip, shade, q).mul(light.add(haze)).add(mix(edge, gold, pulse).mul(echo))
  const strength = varying(lobe).mul(0.98).add(0.41).mul(pulse.mul(0.75).add(0.36))
  const fade = smoothstep(0.28, 1, q).oneMinus().mul(smoothstep(0.2, 2, varying(camera.z.negate())))
  mesh.material.fragmentNode = vec4(color.mul(strength).mul(fade).mul(charge.mul(0.68).add(0.79)), 0)
  return mesh
}

// Sparse luminous volumes strung along old folds. Project each light in
// camera space so that its halo stays round at grazing angles.
export function lights(s: Score, data: DataTexture, haze: boolean) {
  const mesh = copies(1)
  mesh.renderOrder = haze ? -1 : 3
  const id = float(instanceIndex)
  const u = fract(id.mul(0.618034))
  const seed = fract(id.mul(0.754878))
  const speed = fract(id.mul(0.13757))
  const life = fract(seed.add(s.time.mul(0.125)))
  const v = haze ? seed.mul(seed).mul(0.86) : life.mul(life).mul(0.78)
  const { point, axis, lobe, hi, slope } = surface(s, data, u, v)
  const p = point.add(vec3(axis.mul(speed.sub(0.5)).mul(haze ? 1.1 : 0.84), speed.sub(0.5)))
  const camera = cameraViewMatrix.mul(vec4(p, 1))
  const flare = speed.pow(6)
  const size = haze ? speed.mul(2.6).add(1.72).min(camera.z.negate().max(0))
    : flare.mul(0.155).add(0.042).mul(hi.y.mul(0.53).add(1))
  const offset = positionGeometry.xy.mul(size)
  mesh.material.vertexNode = cameraProjectionMatrix.mul(camera.add(vec4(offset, 0, 0)))
  const [, silk, edge, flame, gold] = s.colors
  const underside = smoothstep(0.09, 0.28, v).max(smoothstep(0.4, 1, slope))
  const tone = mix(haze ? silk : edge, haze ? flame : gold, underside)
  const fade = smoothstep(0.4, 3, camera.z.negate()).mul(smoothstep(0.52, 0.78, v).oneMinus())
  const glow = lobe.mul(0.72).add(0.45).mul(fade)
  const q = varying(positionGeometry.xy.mul(2))
  const r2 = q.dot(q)
  if (haze) {
    const power = hi.z.mul(0.22).add(0.19).mul(s.glow)
    mesh.material.fragmentNode = vec4(varying(tone.mul(glow).mul(power)).mul(r2.mul(-4.6).exp()), 0)
  } else {
    const sparkle = sin(id.add(s.time.mul(5))).mul(0.37).add(0.63)
    const burst = hi.y.mul(1.4).add(hi.w).add(s.flux.mul(0.71)).add(0.54)
    const power = sparkle.mul(glow).mul(burst).mul(smoothstep(0, 0.035, life))
    const spot = r2.mul(-30).exp().mul(1.7).add(r2.mul(-4).exp().mul(0.3))
    mesh.material.fragmentNode = vec4(varying(tone.add(0.16).mul(power)).mul(spot), 0)
  }
  return mesh
}
