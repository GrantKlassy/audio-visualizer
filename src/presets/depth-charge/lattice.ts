// Fixed 180 Hz, clamped edges. A 65 × 65 membrane costs one small texture
// upload per display frame regardless of the number of surface vertices.
export const side = 65
const dt = 1 / 180

export class Lattice {
  readonly height = new Float32Array(side * side)
  readonly velocity = new Float32Array(side * side)
  private remainder = 0

  clear() {
    this.height.fill(0)
    this.velocity.fill(0)
    this.remainder = 0
  }

  // A pressure impulse and a surrounding rarefaction. Deposit position as
  // well as momentum so the wave is visible on the very first frame.
  strike(x: number, y: number, amplitude: number, radius: number) {
    const spread = 1 / (radius * radius)
    for (let j = 1; j < side - 1; j++) {
      for (let i = 1; i < side - 1; i++) {
        const d = ((i - x) ** 2 + (j - y) ** 2) * spread
        if (d > 9) continue
        const push = amplitude * (1 - 1.4 * d) * Math.exp(-d)
        const at = j * side + i
        this.height[at] += push
        this.velocity[at] += push * 12
      }
    }
  }

  advance(seconds: number, tension: number, damping: number, resonance: number) {
    this.remainder += Math.min(seconds, 0.08)
    // At maximum tension, c * dt = 0.61 < 1 / sqrt(2) for a 2D stencil.
    const coupling = (55 * tension / 100) ** 2
    const drag = Math.exp(-dt * 3.1 * damping / 100)
    const spring = (8 * resonance / 100) ** 2
    const h = this.height, v = this.velocity
    while (this.remainder + 1e-10 >= dt) {
      this.remainder -= dt
      for (let j = 1; j < side - 1; j++) {
        const end = (j + 1) * side - 1
        for (let i = j * side + 1; i < end; i++) {
          const curvature = h[i - 1] + h[i + 1] + h[i - side] + h[i + side] - 4 * h[i]
          v[i] = (v[i] + (curvature * coupling - spring * h[i]) * dt) * drag
        }
      }
      for (let i = side; i < h.length - side; i++) h[i] += v[i] * dt
    }
  }
}
