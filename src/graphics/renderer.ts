import { LinearSRGBColorSpace, WebGPURenderer } from 'three/webgpu'

export async function createRenderer(canvas: HTMLCanvasElement, forceGL: boolean) {
  const renderer = new WebGPURenderer({
    canvas, forceWebGL: forceGL || !navigator.gpu, alpha: false, depth: false, antialias: false,
  })
  // The preset supplies display-referred color. Skip a full-screen intermediate
  // render target and conversion pass on both backends.
  renderer.outputColorSpace = LinearSRGBColorSpace
  renderer.setClearColor(0x1e1b32, 1)
  try {
    await renderer.init()
    return renderer
  } catch (error) {
    await renderer.dispose().catch(() => {})
    throw error
  }
}
