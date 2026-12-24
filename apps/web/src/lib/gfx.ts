/**
 * The graphics levels. `avatars` is how many people get a full body and `full` how near they must be,
 * `lamps` how many lights are worked out for every pixel, `fog` where things fade from and to. `lite` cuts
 * everything that is only there to look nice: simpler shapes, fewer flowers and fairy lights, no haze, no
 * lamps, and small things far away are left out. `walkers` is how many people stroll through Ramhlun North
 * while it is a No Vehicle Zone, and how many of them get a full body. `tex` is the size of signs, screens and faces, see texSize.ts.
 * `real` is Realistic: shadows, mirroring streets and glow, see Real.tsx. Auto never picks it.
 */
export const GFX = {
  low: { name: 'Low', lite: true, dpr: 0.8, aa: false, avatars: 5, full: 20, lamps: 0, flakes: 160, fx: 0.2, fine: 0.4, beams: 2, lasers: false, walkers: [90, 3], feedMs: 700, fog: [40, 150], tex: 0.5, real: false },
  mid: { name: 'Mid', lite: false, dpr: 1.25, aa: false, avatars: 20, full: 45, lamps: 1, flakes: 900, fx: 0.6, fine: 0.8, beams: 6, lasers: true, walkers: [180, 8], feedMs: 170, fog: [55, 190], tex: 0.75, real: false },
  high: { name: 'High', lite: false, dpr: 1.6, aa: true, avatars: 40, full: 45, lamps: 3, flakes: 1800, fx: 1, fine: 1, beams: 8, lasers: true, walkers: [260, 14], feedMs: 100, fog: [55, 190], tex: 1, real: false },
  super: { name: 'Super', lite: false, dpr: 2, aa: true, avatars: 60, full: 45, lamps: 4, flakes: 3000, fx: 1.4, fine: 1.3, beams: 10, lasers: true, walkers: [340, 20], feedMs: 66, fog: [55, 190], tex: 1, real: false },
  ultra: { name: 'Realistic', lite: false, dpr: 1.75, aa: true, avatars: 60, full: 45, lamps: 4, flakes: 3000, fx: 1.4, fine: 1.3, beams: 10, lasers: true, walkers: [340, 20], feedMs: 66, fog: [55, 190], tex: 1, real: true },
} as const
export type Quality = keyof typeof GFX
export type Level = Quality | 'auto'
export const LEVELS = Object.keys(GFX) as Quality[]
export const lower = (q: Quality): Quality => LEVELS[Math.max(0, LEVELS.indexOf(q) - 1)]

/**
 * Safari hides an iPhone's model, memory and graphics chip, but the screen gives the generation away.
 * Sizes shared by several models count as the weakest of them, and a size not listed is a newer phone.
 */
function iphone(): Quality {
  const w = Math.min(screen.width, screen.height)
  // 3 or 4 GB of memory: the 11, 12, 13, SE and older. The 14, 16e and 17e look the same as the 12 from here
  if ([320, 375, 390, 414].includes(w)) return 'low'
  // 6 GB or more: the 12 and 13 Pro Max, 14 Plus, 14 Pro, 15 and 16
  if ([393, 428, 430].includes(w)) return 'mid'
  // 8 GB or more: the 16 Pro, 17, Air and 18 Pro
  return 'high'
}

/** A first guess from what the browser tells about the device. The frame rate corrects it later, see AutoResolution. */
export function detect(): Quality {
  if (/iphone|ipod/i.test(navigator.userAgent)) return iphone()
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

let strong: boolean | null = null
/** Whether to offer Realistic here. Asked once, as it opens a drawing surface to read the graphics chip. */
export const canReal = () => (strong ??= LEVELS.indexOf(detect()) >= LEVELS.indexOf('high'))
