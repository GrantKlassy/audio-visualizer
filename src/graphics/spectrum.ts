import {
  BoxGeometry, DataTexture, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial,
  PerspectiveCamera, PlaneGeometry, RedFormat, Scene,
} from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, float, fract, fwidth, instanceIndex, mix, normalGeometry,
  positionGeometry, smoothstep, step, textureLoad, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { columns } from '../audio/metrics'
import { History, rows, segments } from './history'
import type { Preset } from './preset'

const scalar = (value: number) => uniform(value)
type Scalar = ReturnType<typeof scalar>
const stageWidth = 48
const span = stageWidth / 0.88

function approach(current: number, target: number, ease: number) {
  return Math.abs(target - current) < 0.0001 ? target : current + (target - current) * ease
}

function towers(data: DataTexture, height: Scalar, reveal: Scalar, phase: Scalar, width: Scalar, gap: Scalar, spacing: Scalar) {
  const cube = new BoxGeometry()
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(cube.index)
  geometry.setAttribute('position', cube.getAttribute('position'))
  geometry.setAttribute('normal', cube.getAttribute('normal'))
  const material = new MeshBasicNodeMaterial()
  const bars = new Mesh(geometry, material)
  bars.frustumCulled = false

  const id = float(instanceIndex)
  const row = id.div(width).add(0.0001).floor()
  const column = id.sub(row.mul(width))
  const level = textureLoad(data, vec2(column, row)).r.mul(255).round()
  const front = step(0.5, row).oneMinus()
  // From straight on we see the dark, unlit slots above each column.
  // The slots retract as the camera moves off-axis to expose the top faces.
  const open = reveal.mul(3).min(1).mul(front).add(front.oneMinus())
  const count = mix(float(segments), level.max(0.06), open)
  const cell = positionGeometry.y.add(0.5).mul(count)
  // Slide old rows smoothly between audio snapshots. The front face
  // always stays at zero depth and receives the newest level immediately.
  const offset = row.sub(1).add(phase).max(0)
  const localZ = float(0.5).sub(positionGeometry.z).mul(0.88)
  const newest = step(row.sub(1).abs(), 0.5)
  const depth = offset.add(localZ).add(newest.mul(phase.oneMinus()).mul(localZ.oneMinus()))
  const position = vec3(
    column.add(0.5).add(positionGeometry.x.mul(gap.oneMinus())).div(width).sub(0.5).mul(stageWidth),
    cell.div(segments).sub(0.425).mul(height),
    depth.negate().mul(reveal).mul(spacing),
  )
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(position, 1))

  const info = varying(vec3(cell, level, offset.mul(spacing)))
  const local = varying(positionGeometry)
  const normal = varying(normalGeometry).abs()
  const top = normal.y
  const y = info.x.sub(top.mul(0.5)), index = y.max(0).floor()
  const horizontal = mix(local.x, local.z, normal.x).abs()
  const lit = step(index.add(0.5), info.y)
  const line = fract(y).sub(0.5).abs()
  const aa = fwidth(y).mul(0.55).clamp(0.012, 0.23)
  const mask = smoothstep(float(0.39).sub(aa), aa.add(0.39), line).oneMinus().max(top)

  // Discrete VU colors with a phosphor-like core, dark seams and lit bevels.
  const green = mix(vec3(0.07, 0.94, 0.27), vec3(0.48, 1, 0.08), index.div(19).min(1))
  const amber = mix(vec3(1, 0.87, 0.08), vec3(1, 0.48, 0.035), step(23, index))
  const vu = mix(mix(green, amber, step(19, index)), vec3(1, 0.15, 0.07), step(26, index))
  const age = smoothstep(0, 22, info.z)
  const trail = mix(vec3(0.02, 0.88, 0.95), vec3(0.48, 0.18, 1), smoothstep(16, 42, info.z))
  const color = mix(vu, trail, age.mul(0.94))
  const edge = smoothstep(0.42, 0.5, horizontal)
  const core = float(1).sub(horizontal.mul(0.26)).sub(line.mul(0.28))
  const light = core.mul(mask).add(0.09).add(edge.mul(0.11))
  const rim = smoothstep(0.41, 0.49, local.x.abs().max(local.z.abs()))
  const shade = normal.x.mul(-0.47).add(1).mul(reveal.mul(-0.32).add(1)).mul(age.mul(-0.63).add(1))
  const face = color.mul(light).mul(shade).add(top.mul(color.mul(0.36).add(0.07).add(rim.mul(0.47))))
  const unlit = vec3(0.045, 0.069, 0.061).mul(mask).mul(reveal.oneMinus())
  const fade = info.z.mul(-0.021).exp()
  const tint = mix(unlit, face, lit).mul(fade)
  material.fragmentNode = vec4(tint, 1)
  return bars
}

// Grid lines share the towers' perspective and depth buffer.
function floorGrid(height: Scalar, reveal: Scalar) {
  const material = new MeshBasicNodeMaterial()
  const floor = new Mesh(new PlaneGeometry(160, 160), material)
  floor.frustumCulled = false
  const grid = positionGeometry.xy
  const pos = vec3(grid.x, height.mul(-0.425).sub(0.02), grid.y.negate().sub(20))
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(pos, 1))
  const p = varying(grid)
  const cell = fract(p.mul(0.5)).sub(0.5).abs().div(fwidth(p).max(0.001))
  const wire = smoothstep(0, 0.65, cell.x.min(cell.y)).oneMinus()
  const fade = smoothstep(12, 58, p.length()).oneMinus()
  material.fragmentNode = vec4(vec3(0.065, 0.29, 0.18).mul(wire).mul(fade).mul(reveal), 1)
  return floor
}

export function createSpectrum(): Preset {
  const scene = new Scene()
  const camera = new PerspectiveCamera(42, 1, 0.1, 800)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const history = new History()
  const data = new DataTexture(history.data, columns, rows, RedFormat)
  const height = scalar(1), reveal = scalar(0), phase = scalar(1)
  const count = scalar(1), gap = scalar(0), spacing = scalar(1)
  const bars = towers(data, height, reveal, phase, count, gap, spacing)
  const floor = floorGrid(height, reveal)
  scene.add(bars, floor)
  let distance = 0, flatHeight = 0, budget = columns * rows
  let x = 0, y = 0, zoom = 1
  let offsetX = 0, offsetY = 0
  let resized = true

  return {
    scene, camera,
    resize(width, pixelsHigh, instances) {
      resized = true
      camera.aspect = width / pixelsHigh
      camera.updateProjectionMatrix()
      flatHeight = span * 0.52 / camera.aspect
      distance = span / camera.aspect / (2 * Math.tan(camera.fov * Math.PI / 360))
      budget = instances
    },
    update(dt, features, display, view, live) {
      const changed = history.update(features, display, live)
      if (!changed && !resized && x === view.x && y === view.y && zoom === view.zoom &&
        offsetX === view.offsetX && offsetY === view.offsetY && gap.value === display.barGap / 100) return false
      resized = false
      if (changed) data.needsUpdate = true
      count.value = display.bars
      gap.value = display.barGap / 100
      phase.value = history.phase
      const ease = motion.matches ? 1 : 1 - Math.exp(-dt * 17)
      x = approach(x, view.x, ease)
      y = approach(y, view.y, ease)
      zoom = approach(zoom, view.zoom, ease)
      const travel = Math.abs(Math.log(zoom)) * 3.5 + Math.hypot(x, y) * 2.4
      const open = travel < 0.003 ? 0 : Math.min(1, travel)
      reveal.value = open
      height.value = flatHeight - open * Math.max(0, flatHeight - 26)
      // Always draw the full live row. Spend the remaining vertex budget
      // on complete history rows so the cost stays bounded at 200 bars.
      const visibleRows = Math.min(rows, Math.floor(budget / display.bars))
      spacing.value = Math.min(3, Math.max(1, 24 / visibleRows))
      bars.geometry.instanceCount = display.bars * (1 + Math.floor((visibleRows - 1) * open))
      floor.visible = open > 0

      const yaw = x * 0.84 - 0.34 * open
      const pitch = open * (0.73 - 0.41 * y)
      const tx = -x * stageWidth * 0.38
      const ty = y * height.value * 0.52
      const radius = distance / zoom
      const horizontal = radius * Math.cos(pitch)
      const tz = Math.max(-open * 9, 0.5 - Math.cos(yaw) * horizontal)
      camera.position.set(tx + Math.sin(yaw) * horizontal, ty + radius * Math.sin(pitch),
        tz + Math.cos(yaw) * horizontal)
      camera.lookAt(tx, ty, tz)
      // Apply screen-plane movement after orbiting to keep the viewing angle.
      offsetX = view.offsetX
      offsetY = view.offsetY
      camera.translateX(-offsetX * span)
      camera.translateY(offsetY * span / camera.aspect)
      return true
    },
    dispose() {
      data.dispose()
      for (const part of [bars, floor]) {
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
