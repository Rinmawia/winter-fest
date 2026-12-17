/** The four graphics levels. `avatars` is how many people get a full body, `lamps` how many lights are worked out for every pixel. */
export const GFX = {
  low: { name: 'Low', dpr: 1, aa: false, avatars: 10, lamps: 1, flakes: 450, fx: 0.35, fine: 0.62, beams: 4, lasers: false, feedMs: 260, shadows: false },
  mid: { name: 'Mid', dpr: 1.25, aa: false, avatars: 20, lamps: 1, flakes: 900, fx: 0.6, fine: 0.8, beams: 6, lasers: true, feedMs: 170, shadows: false },
  high: { name: 'High', dpr: 1.6, aa: true, avatars: 40, lamps: 3, flakes: 1800, fx: 1, fine: 1, beams: 8, lasers: true, feedMs: 100, shadows: false },
  super: { name: 'Super', dpr: 2, aa: true, avatars: 60, lamps: 4, flakes: 3000, fx: 1.4, fine: 1.3, beams: 10, lasers: true, feedMs: 66, shadows: true },
} as const
export type Quality = keyof typeof GFX
export type Level = Quality | 'auto'
export const LEVELS = Object.keys(GFX) as Quality[]
export const lower = (q: Quality): Quality => LEVELS[Math.max(0, LEVELS.indexOf(q) - 1)]

/** A first guess from what the browser tells about the device. The frame rate corrects it later, see AutoResolution. */
export function detect(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = nav.hardwareConcurrency || 4
  const mem = nav.deviceMemory ?? 8
  const phone = matchMedia('(pointer: coarse)').matches
  let gpu = ''
  let size = 4096
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) return 'low'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).toLowerCase()
    size = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { /* the guesses below will do */ }
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu) || size < 4096 || mem <= 2 || cores <= 2) return 'low'
  const adreno = Number(/adreno[^0-9]*(\d{3})/.exec(gpu)?.[1] ?? 0)
  const mali = Number(/mali-g(\d+)/.exec(gpu)?.[1] ?? 0)
  if (phone) {
    if (/apple/.test(gpu)) return 'high'
    if (adreno >= 730 || mali >= 710) return 'high'
    if (adreno >= 618 || (mali >= 68 && mali < 100) || mali >= 610 || /xclipse|immortalis/.test(gpu)) return 'mid'
    return mem >= 8 && cores >= 8 && !adreno && !mali ? 'mid' : 'low'
  }
  if (/rtx|radeon (rx|pro)|apple m\d+ (pro|max|ultra)|arc a7/.test(gpu)) return 'super'
  if (/intel/.test(gpu)) return /iris|arc/.test(gpu) ? 'high' : 'mid'
  return 'high'
}
