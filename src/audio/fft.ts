// Fixed-size, in-place radix-2 FFT. Window, bit reversal and twiddles are
// constructed once. The caller supplies a ring ending at writeIndex.
export class Spectrum {
  private readonly re: Float32Array
  private readonly im: Float32Array
  private readonly hann: Float32Array
  private readonly reverse: Uint16Array
  private readonly cos: Float32Array
  private readonly sin: Float32Array
  private readonly hz: number

  constructor(size: number, rate: number) {
    this.re = new Float32Array(size)
    this.im = new Float32Array(size)
    this.hann = new Float32Array(size)
    this.reverse = new Uint16Array(size)
    this.cos = new Float32Array(size / 2)
    this.sin = new Float32Array(size / 2)
    this.hz = rate / size
    for (let i = 0; i < size; i++) {
      const angle = -2 * Math.PI * i / size
      this.hann[i] = 0.5 - 0.5 * Math.cos(angle)
      this.reverse[i] = (this.reverse[i >> 1] >> 1) | ((i & 1) * (size >> 1))
      if (i < size / 2) {
        this.cos[i] = Math.cos(angle)
        this.sin[i] = Math.sin(angle)
      }
    }
  }

  analyze(ring: Float32Array, writeIndex: number) {
    const { re, im, reverse, hann, cos, sin } = this
    const n = re.length
    for (let i = 0; i < n; i++) {
      re[reverse[i]] = ring[(writeIndex - n + i) & (ring.length - 1)] * hann[i]
    }
    im.fill(0)
    for (let width = 2; width <= n; width *= 2) {
      const half = width >> 1
      const step = n / width
      for (let start = 0; start < n; start += width) {
        for (let j = start, k = 0; j < start + half; j++, k += step) {
          const other = j + half
          const x = re[other] * cos[k] - im[other] * sin[k]
          const y = re[other] * sin[k] + im[other] * cos[k]
          re[other] = re[j] - x
          im[other] = im[j] - y
          re[j] += x
          im[j] += y
        }
      }
    }
  }

  // Positive spectral flux relative to current power. A change of pitch
  // can register even when the overall level stays constant.
  flux(previous: Float32Array) {
    const { re, im } = this
    let rise = 0, power = 0
    for (let i = 1; i < previous.length; i++) {
      const square = re[i] * re[i] + im[i] * im[i]
      const magnitude = Math.sqrt(square)
      const delta = Math.max(0, magnitude - previous[i])
      previous[i] = magnitude
      rise += delta * delta
      power += square
    }
    return Math.sqrt(rise / (power + (re.length * 0.002) ** 2))
  }

  // One-sided RMS, compensating for the Hann window's mean square of 3/8.
  band(low: number, high: number): number {
    const { re, im, hz } = this
    const end = Math.min(re.length / 2, Math.ceil(high / hz))
    let sum = 0
    for (let i = Math.max(1, Math.ceil(low / hz)); i < end; i++) {
      sum += re[i] * re[i] + im[i] * im[i]
    }
    return Math.sqrt(sum * 16 / 3) / re.length
  }

  // Overlap the logarithmic bands. At the bottom of the spectrum the
  // adjacent centers are closer together than the FFT bins.
  level(centerHz: number) {
    const { re, im, hz } = this
    const center = centerHz / hz
    // A band beyond Nyquist must not pick up the last bins through its overlap.
    if (center >= re.length / 2) return 0
    const width = Math.max(1.35, center * 0.04)
    const end = Math.min(re.length / 2, Math.ceil(center + width))
    let sum = 0
    for (let i = Math.max(1, Math.ceil(center - width)); i < end; i++) {
      const weight = 1 - Math.abs(i - center) / width
      sum += (re[i] * re[i] + im[i] * im[i]) * weight * weight
    }
    return Math.sqrt(sum * 16 / 3) / re.length
  }
}
