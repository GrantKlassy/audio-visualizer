import { Quaternion, Vector3 } from 'three/webgpu'

const identity = new Quaternion()
export const cameraDefaults = { rotation: 100, pan: 100, zoom: 100, damping: 45, resume: false }

export class View {
  options = cameraDefaults
  readonly rotation = new Quaternion()
  readonly offset = new Vector3()
  private readonly delta = new Quaternion()
  private readonly axis = new Vector3()
  private rotated = false
  private idle = 0
  dragging = false
  aspect = 1
  zoom = 1

  get returning() { return this.idle > 5 }
  get depth() { return this.rotated || Math.abs(Math.log(this.zoom)) > 0.00001 }
  get exploring() { return this.depth || this.offset.lengthSq() > 1e-12 }

  orbit(x: number, y: number) {
    const angle = Math.hypot(x, y) * Math.PI * 1.5 * this.options.rotation / 100
    if (!angle) return
    this.axis.set(-y, -x, 0).normalize()
    this.rotation.multiply(this.delta.setFromAxisAngle(this.axis, angle)).normalize()
    this.rotated = true
    this.idle = 0
  }

  // Pan in the current screen plane. Retain the 3D pivot when orbiting
  // again, even after crossing a pole or turning upside down.
  private translate(x: number, y: number) {
    this.offset.add(this.axis.set(x * this.aspect, y, 0).applyQuaternion(this.rotation))
    this.idle = 0
  }

  pan(x: number, y: number) {
    const scale = this.options.pan / (100 * this.zoom)
    this.translate(-x * scale, y * scale)
  }

  scale(factor: number, x = 0, y = 0) {
    const previous = this.zoom
    this.zoom = Math.min(10000, Math.max(0.0001, previous * factor ** (this.options.zoom / 100)))
    const shift = (1 / previous - 1 / this.zoom) * 0.5
    this.translate(x * shift, -y * shift)
  }

  advance(dt: number) {
    if (!this.options.resume || this.dragging || !this.exploring) this.idle = 0
    else {
      this.idle += dt
      if (this.idle >= 6.5) this.reset()
      else if (this.returning) {
        // Ease the pivot, logarithmic distance and orientation back together.
        // A fresh gesture interrupts the return at the current pose.
        const remainder = Math.exp(-dt * 6)
        this.rotation.slerp(identity, 1 - remainder)
        this.offset.multiplyScalar(remainder)
        this.zoom **= remainder
      }
    }
  }

  reset() {
    this.rotated = false
    this.idle = 0
    this.rotation.identity()
    this.offset.set(0, 0, 0)
    this.zoom = 1
  }
}

export function bindView(canvas: HTMLCanvasElement, view: View) {
  const points = new Map<number, PointerEvent>()
  let dragging = false
  let tap = -Infinity, tapX = 0, tapY = 0
  function down(event: PointerEvent) {
    if (event.button > 2 || points.size >= 2) return
    view.dragging = true
    dragging = points.size > 0
    canvas.setPointerCapture(event.pointerId)
    points.set(event.pointerId, event)
  }
  function move(event: PointerEvent) {
    const old = points.get(event.pointerId)
    if (!old) return
    const w = canvas.clientWidth, h = canvas.clientHeight
    const x = event.clientX, y = event.clientY
    if (!dragging && Math.hypot(x - old.clientX, y - old.clientY) < 4) return
    dragging = true
    if (points.size === 2) {
      for (const other of points.values()) {
        if (other === old) continue
        const before = Math.hypot(other.clientX - old.clientX, other.clientY - old.clientY)
        const after = Math.hypot(other.clientX - x, other.clientY - y)
        if (before > 4 && after > 4) {
          view.scale(after / before, (x + other.clientX) / w - 1, (y + other.clientY) / h - 1)
        }
      }
    }
    const dx = (x - old.clientX) / w / points.size
    const dy = (y - old.clientY) / h / points.size
    if (points.size === 2 || (event.buttons & 6) || event.shiftKey) view.pan(dx, dy)
    else view.orbit(dx, dy)
    points.set(event.pointerId, event)
  }
  function end(event: PointerEvent) {
    if (!dragging && event.pointerType === 'touch' && event.type === 'pointerup') {
      if (event.timeStamp - tap < 350 && Math.hypot(event.clientX - tapX, event.clientY - tapY) < 28) {
        view.reset()
        tap = -Infinity
      } else {
        tap = event.timeStamp
        tapX = event.clientX
        tapY = event.clientY
      }
    }
    points.delete(event.pointerId)
    view.dragging = points.size > 0
  }
  function doubleClick(event: MouseEvent) {
    if (!dragging) view.reset()
    event.stopPropagation()
  }
  function preventMenu(event: MouseEvent) {
    event.preventDefault()
  }
  function ignoreDrag(event: MouseEvent) {
    // Only a deliberate tap should restore hidden controls.
    if (dragging) event.stopPropagation()
  }
  function wheel(event: WheelEvent) {
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
    const delta = event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002)
    view.scale(Math.exp(Math.max(-1, Math.min(1, -delta))), event.clientX / canvas.clientWidth * 2 - 1,
      event.clientY / canvas.clientHeight * 2 - 1)
  }
  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey ||
      event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
    const move = event.shiftKey ? 'pan' : 'orbit'
    switch (event.key) {
      case '+': case '=': view.scale(1.2); break
      case '-': view.scale(1 / 1.2); break
      case '0': view.reset(); break
      case 'ArrowLeft': view[move](-0.07, 0); break
      case 'ArrowRight': view[move](0.07, 0); break
      case 'ArrowUp': view[move](0, -0.07); break
      case 'ArrowDown': view[move](0, 0.07); break
      default: return
    }
    event.preventDefault()
  }

  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('contextmenu', preventMenu)
  canvas.addEventListener('lostpointercapture', end)
  canvas.addEventListener('pointercancel', end)
  canvas.addEventListener('click', ignoreDrag)
  canvas.addEventListener('dblclick', doubleClick)
  canvas.addEventListener('wheel', wheel, { passive: false })
  document.addEventListener('keydown', key)
  return () => {
    view.dragging = false
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', end)
    canvas.removeEventListener('contextmenu', preventMenu)
    canvas.removeEventListener('lostpointercapture', end)
    canvas.removeEventListener('pointercancel', end)
    canvas.removeEventListener('click', ignoreDrag)
    canvas.removeEventListener('dblclick', doubleClick)
    canvas.removeEventListener('wheel', wheel)
    document.removeEventListener('keydown', key)
  }
}
