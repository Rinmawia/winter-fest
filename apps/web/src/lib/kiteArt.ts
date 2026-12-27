import { type KiteDesign, type KiteShape, kiteDesign } from '@winter-fest/shared'

/** The right half of each kite, from its top to its bottom, one metre up and down from the middle. The left half is the same. */
export const OUTLINES: Record<KiteShape, readonly (readonly [number, number])[]> = {
  diamond: [[0, 1], [0.8, 0.28], [0, -1]],
  delta: [[0, 0.95], [1.05, -0.5], [0.34, -0.38], [0, -0.72]],
  rokkaku: [[0, 1], [0.72, 0.56], [0.72, -0.56], [0, -1]],
  barn: [[0, 0.92], [0.42, 0.92], [0.88, 0.4], [0.88, -0.3], [0, -1]],
}
/** Half of what the picture takes in, so that every shape fits. */
export const REACH = 1.1
const SIZE = 160

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2
const path = (g: G, pts: readonly (readonly [number, number])[]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath() }
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill() }

/** Every pattern covers at least a circle of radius 1.6 round the middle. */
function pattern(g: G, { pattern: p, colors: [a, b, c, light, dark], count: n, turn }: KiteDesign) {
  const all = [a, b, c]
  const R = 1.6
  const step = 2.2 / n
  g.fillStyle = a
  g.fillRect(-R, -R, R * 2, R * 2)
  const rows = Math.ceil(R / step)
  if (p === 'quarters') {
    const four = [a, b, n % 2 ? a : c, n % 2 ? b : light]
    four.forEach((col, i) => { g.fillStyle = col; g.fillRect(i === 0 || i === 3 ? 0 : -R, i < 2 ? 0 : -R, R, R) })
  } else if (p === 'stripes') {
    g.rotate(turn)
    for (let i = -rows; i <= rows; i++) { g.fillStyle = [a, b, light, c][(i + rows) % 4]; g.fillRect(-R, i * step - step / 2, R * 2, step + 0.01) }
  } else if (p === 'chevrons') {
    for (let i = rows + 3; i >= -rows - 3; i--) { g.fillStyle = [a, light, b, c][(i + rows + 3) % 4]; const y = i * step; path(g, [[-R, y - R], [0, y], [R, y - R], [R, -4], [-R, -4]]); g.fill() }
  } else if (p === 'rays') {
    const k = n * 4
    for (let i = 0; i < k; i++) { g.fillStyle = i % 2 ? light : all[(i / 2) % (n % 3 ? 2 : 3) | 0]; path(g, [[0, 0], [Math.cos((i / k) * TAU) * 2, Math.sin((i / k) * TAU) * 2], [Math.cos(((i + 1) / k) * TAU) * 2, Math.sin(((i + 1) / k) * TAU) * 2]]); g.fill() }
  } else if (p === 'rings') {
    for (let i = n + 2; i > 0; i--) disc(g, 0, 0, i * (1.2 / n), [a, light, b, c][i % 4])
  } else if (p === 'checks') {
    g.rotate(turn % (Math.PI / 2))
    for (let i = -rows - 1; i <= rows; i++) for (let k = -rows - 1; k <= rows; k++) if ((i + k) & 1) { g.fillStyle = i & 1 ? b : light; g.fillRect(i * step, k * step, step, step) }
  } else if (p === 'dots') {
    for (let i = -rows - 1; i <= rows + 1; i++) for (let k = -rows - 1; k <= rows + 1; k++) disc(g, (i + (k & 1) / 2) * step, k * step, step * 0.32, [b, light, c][Math.abs(i + k) % 3])
  } else if (p === 'puan') {
    // Dark cloth with bands of color, and a zigzag and little diamonds woven into every other one
    g.fillStyle = dark
    g.fillRect(-R, -R, R * 2, R * 2)
    for (let i = -rows; i <= rows; i++) {
      const y = i * step
      g.fillStyle = i & 1 ? a : b
      g.fillRect(-R, y - step * 0.36, R * 2, step * 0.72)
      for (let x = -R; x < R; x += step * 0.5) {
        g.fillStyle = i & 1 ? light : dark
        if (i & 1) path(g, [[x, y - step * 0.2], [x + step * 0.25, y + step * 0.2], [x + step * 0.5, y - step * 0.2], [x + step * 0.5, y - step * 0.05], [x + step * 0.25, y + step * 0.34], [x, y - step * 0.05]])
        else path(g, [[x, y], [x + step * 0.17, y + step * 0.24], [x + step * 0.34, y], [x + step * 0.17, y - step * 0.24]])
        g.fill()
      }
    }
  } else if (p === 'scales') {
    for (let k = -rows * 2 - 1; k <= rows * 2 + 1; k++) for (let i = -rows - 1; i <= rows + 1; i++) {
      const [x, y] = [(i + (k & 1) / 2) * step, k * step * 0.5]
      disc(g, x, y, step * 0.56, light)
      disc(g, x, y, step * 0.47, all[Math.abs(k + rows * 6) % 3])
    }
  } else {
    g.rotate(turn)
    g.lineWidth = step * 0.55
    for (let i = -rows - 1; i <= rows + 1; i++) {
      g.strokeStyle = [b, light, c][Math.abs(i + rows * 3) % 3]
      g.beginPath()
      for (let x = -R; x <= R; x += 0.08) g.lineTo(x, i * step + Math.sin(x * 5) * step * 0.35)
      g.stroke()
    }
  }
}
function mark(g: G, { mark: m, colors: [a, , c, light, dark] }: KiteDesign) {
  if (m === 'none') return
  const y = 0.12
  if (m === 'eyes') for (const s of [-1, 1]) { disc(g, s * 0.27, y, 0.21, light); disc(g, s * 0.25, y - 0.03, 0.11, dark); disc(g, s * 0.25 + 0.04, y + 0.03, 0.035, light) }
  else {
    disc(g, 0, y, 0.4, light)
    g.fillStyle = m === 'heart' ? a : m === 'sun' ? c : dark
    if (m === 'heart') { g.beginPath(); g.moveTo(0, y - 0.24); g.bezierCurveTo(-0.5, y + 0.08, -0.16, y + 0.36, 0, y + 0.12); g.bezierCurveTo(0.16, y + 0.36, 0.5, y + 0.08, 0, y - 0.24); g.fill() }
    else {
      const k = m === 'sun' ? 24 : 10
      path(g, Array.from({ length: k }, (_, i) => { const r = i % 2 ? (m === 'sun' ? 0.22 : 0.13) : 0.33; const w = Math.PI / 2 + (i / k) * TAU; return [Math.cos(w) * r, y + Math.sin(w) * r] as const }))
      g.fill()
      if (m === 'sun') disc(g, 0, y, 0.13, light)
    }
  }
}
/** A player's kite as a flat picture, clear around it. */
export function drawKite(d: KiteDesign): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = cv.height = SIZE
  const g = cv.getContext('2d')!
  g.setTransform(SIZE / 2 / REACH, 0, 0, -SIZE / 2 / REACH, SIZE / 2, SIZE / 2)
  const half = OUTLINES[d.shape]
  const outline = [...half, ...half.slice(1, -1).map(([x, y]) => [-x, y] as const).reverse()]
  const [, , c, light, dark] = d.colors
  g.save()
  path(g, outline)
  g.clip()
  g.save()
  pattern(g, d)
  g.restore()
  // The sticks shine through the cloth
  g.globalAlpha = 0.35
  g.strokeStyle = dark
  g.lineWidth = 0.035
  g.beginPath()
  g.moveTo(0, 1.1)
  g.lineTo(0, -1.1)
  const wide = half.reduce((m, p) => (p[0] > m[0] ? p : m))
  g.moveTo(-wide[0], wide[1])
  g.lineTo(wide[0], wide[1])
  g.stroke()
  g.globalAlpha = 1
  mark(g, d)
  path(g, outline)
  g.strokeStyle = d.border ? light : c
  g.lineWidth = d.border ? 0.17 : 0.08
  g.stroke()
  g.restore()
  return cv
}
const pictures = new Map<string, string>()
/** The same for the store, the bag and the buttons. */
export function kitePicture(seed: string): string {
  let url = pictures.get(seed)
  if (!url) pictures.set(seed, (url = drawKite(kiteDesign(seed)).toDataURL()))
  return url
}
