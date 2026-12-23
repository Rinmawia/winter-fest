import { type AvatarLook, HEADS, type HeadShape, worn } from '@winter-fest/shared'
import * as THREE from 'three'
import { HEAD, blend, shade, shape, skull } from './clay.ts'
import { fit, texScale } from './texSize.ts'

/** The face is a picture on a thin patch over the front of the head: two drawings side by side, eyes open and eyes shut. */
const HALF = 0.205
const PX = 320
const patch = (shut: boolean) => {
  const nu = 18
  const nv = 16
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const [x, y, z] = skull(-58 + (i / nu) * 116, 52 + (j / nv) * 96, 0.0025)
    pos.push(x, y, z)
    uv.push((0.5 + x / (HALF * 2)) / 2 + (shut ? 0.5 : 0), 0.5 + (y - HEAD.up + 0.04) / (HALF * 2))
    if (i < nu && j < nv) { const a = j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const both = (shut: boolean) => Object.fromEntries(HEADS.map((h) => { const was = shape.now; shape.now = h; const g = patch(shut); shape.now = was; return [h, g] })) as Record<HeadShape, THREE.BufferGeometry>
export const OPEN = both(false)
export const SHUT = both(true)

type G = CanvasRenderingContext2D
/** Draws in centimetres from the middle of the face, y up. */
function draw(g: G, l: AvatarLook, shut: boolean) {
  const skinDark = blend(l.skin, '#7a2d20', 0.45)
  const ink = '#1a1214'
  const iris = l.colors.eyes ?? '#2a1c17'
  const lip = l.colors.lips ?? '#d98a7e'
  const ell = (x: number, y: number, rx: number, ry: number, c: string, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill() }
  const line = (pts: number[], w: number, c: string, close = false) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else if (pts.length === 8) g.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]); else g.lineTo(pts[2], pts[3]); if (close) { g.closePath(); g.fillStyle = c; g.fill() } else g.stroke() }
  const soft = (x: number, y: number, r: number, c: string, a: number) => {
    const k = g.createRadialGradient(x, y, 0, x, y, r)
    k.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0'))
    k.addColorStop(1, `${c}00`)
    g.fillStyle = k
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // Cheeks. Everybody has a little warmth, some have more
  for (const s of [1, -1]) soft(12.2 * s, -5.2, 6.4, '#f0654f', l.face === 'blush' ? 0.5 : l.face === 'cold' ? 0.34 : 0.18)
  if (l.face === 'cold') soft(0, -2.6, 4.4, '#ee5b4a', 0.5)
  if (l.face === 'freckles') for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1; ell(s * (3.2 + ((i * 2.63) % 8.6)), -3.4 - ((i * 1.37) % 3.2), 0.34, 0.34, blend(l.skin, '#8a4a2a', 0.55)) }
  if (l.face === 'mole') ell(7.6, -7.6, 0.5, 0.5, '#2a1a16')
  if (l.face === 'stars' || l.face === 'frost') for (const s of [1, -1]) for (const [x, y, r] of [[13.2, -3.2, 1.5], [10, -4.8, 0.95], [15, -5.6, 0.8]]) {
    g.fillStyle = l.face === 'stars' ? (r > 1 ? '#f2bf2f' : '#ff8f6b') : r > 1 ? '#e9fbff' : '#8fdcff'
    g.beginPath()
    const n = l.face === 'stars' ? 10 : 12
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const k = i % 2 ? r * (l.face === 'stars' ? 0.45 : 0.3) : r; g.lineTo(x * s + Math.sin(a) * k, y + Math.cos(a) * k) }
    g.fill()
  }

  for (const s of [1, -1]) {
    g.save()
    g.translate(8.7 * s, 0)
    g.scale(s, 1)
    const wink = l.eyes === 'wink' && s < 0
    const [rx, ry, tilt] = ({ round: [4.1, 4.4, 0], almond: [4.5, 3.5, 0.1], sleepy: [4.3, 3.9, 0], lashes: [4.2, 4.3, 0.04], cat: [4.6, 3.6, 0.2], smile: [4, 4, 0], wink: [4.1, 4.4, 0], sparkle: [4.4, 4.7, 0], hooded: [4.3, 3.6, 0.02], narrow: [4.6, 2.8, 0.05], deep: [3.9, 3.7, 0], sharp: [4.5, 3.3, -0.1], kind: [4.1, 3.9, -0.05] } as Record<string, [number, number, number]>)[l.eyes] ?? [4.1, 4.4, 0]
    if (l.eyes === 'smile' || wink) line([-3.5, -0.9, 0, 3.4, 3.7, -0.9], 1.05, ink)
    else if (shut) line([-3.5, 0, 0, -2.6, 3.7, 0.2], 0.95, ink)
    else {
      g.save()
      g.rotate(tilt)
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.clip()
      ell(0, 0, rx, ry, '#fffdf9')
      soft(0, ry, ry * 1.4, '#8a7468', 0.35)
      const r = Math.min(ry * 0.94, 3.8)
      ell(0.1 - 0.35, -0.15, r, r, shade(iris, -0.45))
      ell(0.1 - 0.35, -0.35, r * 0.86, r * 0.86, iris)
      ell(0.1 - 0.35, -1.2, r * 0.62, r * 0.5, shade(iris, 0.28))
      ell(0.1 - 0.35, -0.1, r * 0.46, r * 0.5, '#120c0e')
      if (l.eyes === 'sparkle') { g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const k = i % 2 ? 0.5 : 2.1; g.lineTo(-0.2 + Math.sin(a) * k, 0.2 + Math.cos(a) * k) } g.fill() }
      else { ell(0.95 * s, 1.25, 0.98, 0.98, '#ffffff'); ell(-1.2 * s, -1.5, 0.5, 0.5, '#ffffffcc') }
      if (l.eyes === 'sleepy') { g.fillStyle = blend(l.skin, '#c06a56', 0.16); g.fillRect(-5, 1.15, 10, 5) }
      // A heavy lid over the top of the eye
      if (l.eyes === 'hooded') { g.fillStyle = blend(l.skin, '#c06a56', 0.12); g.beginPath(); g.ellipse(0, ry * 1.05, rx * 1.2, ry * 0.62, 0, 0, 7); g.fill() }
      g.restore()
      const top = l.eyes === 'sleepy' ? 1.2 : l.eyes === 'hooded' ? ry * 0.45 : ry
      g.save()
      g.rotate(tilt)
      if (l.eyes === 'sleepy') line([-rx, 0.9, 0, 1.5, rx + 0.4, 1.0], 0.95, ink)
      else if (l.eyes === 'hooded') { line([-rx, ry * 0.42, 0, ry * 0.62, rx + 0.3, ry * 0.4], 1.0, ink); line([-rx * 0.9, ry * 1.25, 0, ry * 1.7, rx * 1.05, ry * 1.2], 0.35, skinDark) }
      else { g.strokeStyle = ink; g.lineWidth = 0.95; g.beginPath(); g.ellipse(0, 0, rx + 0.1, ry + 0.1, 0, 0.12, Math.PI - 0.2); g.stroke() }
      if (l.eyes === 'deep') { soft(0, ry + 1.4, rx * 1.1, shade(l.skin, -0.5), 0.35); line([-rx * 0.95, ry + 1.1, 0, ry + 2.1, rx * 1.05, ry + 1.1], 0.5, skinDark) }
      if (l.eyes === 'kind') line([rx * 0.55, -ry * 1.2, rx * 1.05, -ry * 0.95, rx * 1.35, -ry * 0.5], 0.3, skinDark)
      const lash = { lashes: 4, cat: 2, sparkle: 3, almond: 2, hooded: 0, narrow: 0, deep: 0, sharp: 0, kind: 0 }[l.eyes as string] ?? 1
      for (let i = 0; i < lash; i++) { const a = 0.2 + i * 0.3; const x = Math.cos(a) * rx; const y = Math.sin(a) * Math.min(top, ry); line([x - 0.3, y, x + 0.9, y + 0.3, x + 1.5 + (l.eyes === 'cat' ? 0.9 : 0), y + 1.3 - i * 0.05], 0.55, ink) }
      line([-rx * 0.7, -ry * 0.82, 0, -ry * 1.12, rx * 0.8, -ry * 0.74], 0.28, skinDark)
      g.restore()
    }
    // Brows
    const b = blend(l.colors.hair ?? ink, '#1a1214', 0.35)
    const y = l.eyes === 'sparkle' || l.eyes === 'round' ? 6.7 : 6.1
    if (l.brows === 'soft') line([-3.2, y, 0.4, y + 1.9, 4, y + 0.2], 1.0, b)
    else if (l.brows === 'straight') line([-3.2, y + 0.6, 0.4, y + 1.0, 4.2, y + 0.4], 1.15, b)
    else if (l.brows === 'bold') line([-3.5, y - 0.2, 0.2, y + 2, 4.4, y + 0.4], 1.75, b)
    else if (l.brows === 'arched') line([-3.2, y - 0.1, 1.6, y + 3, 4.4, y - 0.2], 0.95, b)
    else line([-3, y + 0.3, 0.4, y + 1.8, 4, y + 0.3], 0.5, b)
    g.restore()
  }

  const dark = shade(lip, -0.45)
  const y = -9.6
  if (l.lips === 'smile') { line([-2.7, y + 0.5, 0, y - 1.5, 2.7, y + 0.5], 0.55, dark); line([-1.3, y - 1, 0, y - 2, 1.3, y - 1], 0.75, lip) }
  else if (l.lips === 'calm') { line([-2.3, y, -0.8, y + 0.9, 0.8, y + 0.9, 2.3, y], 0.9, lip); line([-2.5, y - 0.1, 0, y - 0.3, 2.5, y - 0.1], 0.45, dark); line([-1.4, y - 0.8, 0, y - 1.5, 1.4, y - 0.8], 0.9, lip) }
  else if (l.lips === 'grin') { line([-3.2, y + 0.9, 0, y - 3.6, 3.2, y + 0.9], 0.3, dark, true); line([-2.7, y + 0.65, 0, y - 0.6, 2.7, y + 0.65], 0.2, '#fffdf8', true); line([-3.3, y + 1, 0, y + 0.5, 3.3, y + 1], 0.45, dark) }
  else if (l.lips === 'pout') { ell(-0.8, y + 0.25, 1.1, 0.8, lip); ell(0.8, y + 0.25, 1.1, 0.8, lip); ell(0, y - 0.8, 1.5, 0.9, shade(lip, 0.1)); line([-1.7, y - 0.2, 0, y - 0.5, 1.7, y - 0.2], 0.35, dark) }
  else if (l.lips === 'sing') { ell(0, y - 0.4, 2, 2.4, lip); ell(0, y - 0.4, 1.45, 1.85, '#4a1620'); ell(0, y - 1.5, 1, 0.7, '#e8707c') }
  else if (l.lips === 'smirk') { line([-2.2, y - 0.4, 0.6, y - 1, 2.8, y + 0.9], 0.6, dark); line([-0.9, y - 1.2, 0.3, y - 1.7, 1.4, y - 0.9], 0.7, lip) }
  else if (l.lips === 'line') { line([-2.6, y + 0.1, 0, y - 0.2, 2.6, y + 0.1], 0.55, dark); line([-1.2, y - 1.1, 0, y - 1.45, 1.2, y - 1.1], 0.55, shade(lip, -0.1)) }
  else if (l.lips === 'thin') { line([-2.4, y + 0.3, 0, y - 0.5, 2.4, y + 0.3], 0.45, dark); line([-1, y - 1.1, 0, y - 1.3, 1, y - 1.1], 0.35, lip) }
  else if (l.lips === 'laugh') { line([-3, y + 0.8, 0, y - 4.4, 3, y + 0.8], 0.3, '#4a1620', true); line([-2.6, y + 0.65, 0, y - 0.1, 2.6, y + 0.65], 0.2, '#fffdf8', true); ell(0, y - 2.1, 1.3, 0.7, '#e8707c'); line([-3.1, y + 0.85, 0, y + 0.4, 3.1, y + 0.85], 0.45, dark) }
  else if (l.lips === 'full') { ell(0, y - 1.05, 2.2, 1.05, lip); ell(-0.95, y + 0.35, 1.3, 0.62, shade(lip, -0.08)); ell(0.95, y + 0.35, 1.3, 0.62, shade(lip, -0.08)); line([-2.4, y - 0.05, 0, y - 0.3, 2.4, y - 0.05], 0.45, dark); ell(0.6, y - 0.8, 0.6, 0.3, '#ffffff55') }
  else if (l.lips === 'half') { line([-2.5, y + 0.1, 0.4, y - 0.5, 2.8, y + 1.1], 0.55, dark); line([-1, y - 1.1, 0.3, y - 1.4, 1.4, y - 1], 0.6, lip); line([2.6, y + 1.4, 3, y + 0.6], 0.3, skinDark) }
  else { line([-2.7, y + 0.5, 0, y - 1, 2.7, y + 0.5], 0.6, dark); ell(0.8, y - 1.3, 1.15, 1.35, '#f0788c'); line([0.8, y - 0.6, 0.8, y - 1.7], 0.25, '#c84a62') }
}

const faces = new Map<string, THREE.Material>()
export function faceOf(own: AvatarLook): THREE.Material {
  const l = worn(own)
  const key = [l.skin, l.face, l.brows, l.eyes, l.lips, l.colors.eyes, l.colors.lips, l.colors.hair, texScale()].join()
  let m = faces.get(key)
  if (m) return m
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')!
  const tex = new THREE.CanvasTexture(canvas)
  fit({ canvas, g, tex, w: PX * 2, h: PX })
  g.lineCap = g.lineJoin = 'round'
  for (const shut of [false, true]) {
    g.save()
    g.beginPath(); g.rect(shut ? PX : 0, 0, PX, PX); g.clip()
    const k = PX / (HALF * 200)
    // The patch looks a little down, so the middle of the eyes is at zero
    g.translate((shut ? PX : 0) + PX / 2, PX / 2)
    g.scale(k, -k)
    draw(g, l, shut)
    g.restore()
  }
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  m = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.06, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  faces.set(key, m)
  if (faces.size > 120) { const [k, old] = faces.entries().next().value!; (old as THREE.MeshLambertMaterial).map!.dispose(); old.dispose(); faces.delete(k) }
  return m
}

/** Rice beer: a white disc with a black spiral, laid over each eye and spun. */
export const SPIRAL_GEO = new THREE.CircleGeometry(0.047, 28)
let spiralMat: THREE.Material | null = null
export function spiralMat_() {
  if (spiralMat) return spiralMat
  const n = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fffdf9'
  g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 1, 0, 7); g.fill()
  g.strokeStyle = '#1a1214'
  g.lineWidth = 7
  g.lineCap = 'round'
  g.beginPath()
  for (let i = 0; i <= 160; i++) { const a = (i / 160) * Math.PI * 6; const r = (i / 160) * (n / 2 - 8); g.lineTo(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r) }
  g.stroke()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  spiralMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  return spiralMat
}
const eyes = new Map<HeadShape, [number, number, number]>()
/** Where the right eye sits on the head (the left is the mirror), found on the skull itself. */
export function eyeSpot(h: HeadShape): [number, number, number] {
  let e = eyes.get(h)
  if (e) return e
  const was = shape.now
  shape.now = h
  const want = [0.087, HEAD.up - 0.04]
  let best = Infinity
  for (let phi = -58; phi <= 58; phi += 0.5) for (let th = 52; th <= 148; th += 0.5) {
    const [x, y, z] = skull(phi, th, 0.0045)
    const d = (x - want[0]) ** 2 + (y - want[1]) ** 2
    if (d < best) { best = d; e = [x, y, z] }
  }
  shape.now = was
  eyes.set(h, e!)
  return e!
}
