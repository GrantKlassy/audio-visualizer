const clamp = (value: number, max: number) => Math.max(-max, Math.min(max, value))

// Drag distances are fractions of the viewport. A logarithmic zoom makes
// equal wheel steps reversible, including on a high-resolution trackpad.
export class View {
  x = 0
  y = 0
  offsetX = 0
  offsetY = 0
  zoom = 1

  get exploring() {
    return this.x !== 0 || this.y !== 0 || this.offsetX !== 0 || this.offsetY !== 0 || Math.abs(this.zoom - 1) > 0.001
  }

  orbit(x: number, y: number) {
    this.x = clamp(this.x + x * 2 / this.zoom, 1)
    this.y = clamp(this.y + y * 2 / this.zoom, 1)
  }

  pan(x: number, y: number) {
    this.offsetX = clamp(this.offsetX + x / this.zoom, 0.8)
    this.offsetY = clamp(this.offsetY + y / this.zoom, 0.65)
  }

  scale(factor: number, x = 0, y = 0) {
    const previous = this.zoom
    this.zoom = Math.min(4, Math.max(0.55, previous * factor))
    const delta = 1 / this.zoom - 1 / previous
    this.x = clamp(this.x + x * delta, 1)
    this.y = clamp(this.y + y * delta, 1)
  }

  reset() {
    this.x = this.y = this.offsetX = this.offsetY = 0
    this.zoom = 1
  }
}

export function bindView(canvas: HTMLCanvasElement, view: View) {
  const points = new Map<number, PointerEvent>()
  let dragging = false
  function down(event: PointerEvent) {
    if ((event.button !== 0 && event.button !== 2) || points.size >= 2) return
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
    if (points.size === 2 || (event.buttons & 2) || event.shiftKey) view.pan(dx, dy)
    else view.orbit(dx, dy)
    points.set(event.pointerId, event)
  }
  function end(event: PointerEvent) {
    points.delete(event.pointerId)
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
    view.scale(Math.exp(-clamp(delta, 0.6)), event.clientX / canvas.clientWidth * 2 - 1,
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
  canvas.addEventListener('dblclick', ignoreDrag)
  canvas.addEventListener('wheel', wheel, { passive: false })
  document.addEventListener('keydown', key)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', end)
    canvas.removeEventListener('contextmenu', preventMenu)
    canvas.removeEventListener('lostpointercapture', end)
    canvas.removeEventListener('pointercancel', end)
    canvas.removeEventListener('click', ignoreDrag)
    canvas.removeEventListener('dblclick', ignoreDrag)
    canvas.removeEventListener('wheel', wheel)
    document.removeEventListener('keydown', key)
  }
}
