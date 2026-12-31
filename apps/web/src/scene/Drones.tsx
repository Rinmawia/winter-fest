import { useFrame } from '@react-three/fiber'
import { AD_TIERS, DRONE_FRAME_MS, DRONE_SEQUENCE, NEW_YEAR_DRONE_FRAMES, type DroneFrame, SUPER_TIERS, droneSlot, newYearDroneFrame, newYearShow, sponsorLogo, sponsorSky } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useBiz } from '../lib/biz.ts'
import { serverNow } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'
import { loadLogo } from './BizScene.tsx'
import { FONT, makeCanvas, wrap } from './prims.tsx'

/** The sky canvas. Shapes are drawn for 360 by 200 and scaled up by K. A finer canvas packs the drones closer. */
const CW = 720
const CH = 405
const K = CW / 360
/** Canvas pixels to metres: the show is about 39 metres wide. */
const SCALE = 0.06
/** Above the west row of stalls, between the stage and the park gate. */
export const DRONES = { x: -46, y: 26, z: 24, k: 0.9 }
/** The way the show faces right now, so the stage cam can film it from the front. */
export const droneFace = { ry: 0 }
/** How many drones fly, by graphics level. More drones make finer letters and pictures. */
const FLEET = { low: 2600, mid: 7500, high: 11000, super: 15000, ultra: 15000 } as const
const pad = makeCanvas(CW, CH, true)
const small = makeCanvas(96, 96, true)
const srgbLinear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4

/** A picture in the sky: a super chat's own, or a business logo. Text goes beside it. */
type Frame = Exclude<DroneFrame, { kind: 'sponsor' }> | { kind: 'image'; img: HTMLImageElement | HTMLCanvasElement; text: string; color: string }

/** Writes text into a box of the canvas, as big as fits. Returns a dot spacing that keeps it readable. */
function paint(text: string, x0: number, w: number) {
  const g = pad.g
  g.fillStyle = '#fff'
  // Narrow lines keep the message readable on a phone held upright
  let size = 144
  let lines: string[] = []
  for (; size > 26; size -= 2) {
    g.font = `700 ${size}px ${FONT}`
    lines = wrap(g, text, w * 0.86)
    if (lines.length * size <= CH - 10 && lines.every((l) => g.measureText(l).width <= w - 10)) break
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, x0 + w / 2, CH / 2 + (i - (lines.length - 1) / 2) * size))
  return Math.max(2, Math.min(8, Math.round(size / 18)))
}

/** Line drawings, as strokes through points on the same canvas. `hue` 0 is white and 1 the color of the frame. */
type Line = { pts: [number, number][]; hue: 0 | 1 }
const arc = (x: number, y: number, rx: number, ry: number, a0: number, a1: number, hue: 0 | 1): Line => ({ hue, pts: Array.from({ length: 33 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 32; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] }) })
const line = (hue: 0 | 1, ...pts: [number, number][]): Line => ({ pts, hue })
const bird = (x: number, y: number, k: number): Line => line(0, [x - 12 * k, y - 4 * k], [x - 5 * k, y - 7 * k], [x, y], [x + 5 * k, y - 7 * k], [x + 12 * k, y - 4 * k])
const PI = Math.PI
const SHAPES: Record<Extract<DroneFrame, { kind: 'shape' }>['shape'], () => Line[]> = {
  // A chapel on a hill, with birds
  church: () => [
    { hue: 1, pts: Array.from({ length: 41 }, (_, i) => [20 + i * 8, 178 - Math.sin((i / 40) * PI) * 34 + Math.sin(i * 0.5) * 2]) }, { hue: 1, pts: Array.from({ length: 31 }, (_, i) => [60 + i * 8, 194 - Math.sin((i / 30) * PI) * 18]) },
    line(0, [128, 148], [128, 100], [172, 74], [216, 100], [216, 146]), line(0, [172, 74], [172, 60]), line(0, [156, 84], [156, 52], [172, 30], [188, 52], [188, 84]), line(0, [172, 30], [172, 6]), line(0, [164, 14], [180, 14]),
    line(0, [162, 144], [162, 118]), arc(172, 118, 10, 11, PI, 2 * PI, 0), line(0, [182, 118], [182, 144]), arc(172, 62, 6, 6, 0, 2 * PI, 1), line(1, [140, 128], [140, 112]), line(1, [204, 128], [204, 112]),
    line(0, [216, 100], [262, 100], [262, 150]), line(0, [196, 76], [244, 76], [262, 100]), bird(70, 60, 1.1), bird(102, 34, 0.9), bird(286, 40, 1.2), bird(318, 66, 0.8),
  ],
  snowflake: () => Array.from({ length: 6 }, (_, i): Line[] => {
    const a = (i * PI) / 3 - PI / 2
    const at = (r: number, side: number): [number, number] => [180 + Math.cos(a) * r - Math.sin(a) * side, 100 + Math.sin(a) * r + Math.cos(a) * side]
    return [line(0, at(10, 0), at(94, 0)), line(1, at(78, -22), at(56, 0), at(78, 22)), line(1, at(50, -15), at(34, 0), at(50, 15))]
  }).flat(),
  tree: () => [
    line(1, [180, 22], [150, 62], [166, 62], [132, 106], [152, 106], [112, 160], [248, 160], [208, 106], [228, 106], [194, 62], [210, 62], [180, 22]), line(0, [170, 160], [170, 184], [190, 184], [190, 160]),
    { hue: 0, pts: Array.from({ length: 11 }, (_, i) => { const r = i % 2 ? 5 : 13; return [180 + Math.sin((i * PI) / 5) * r, 12 - Math.cos((i * PI) / 5) * r] }) }, arc(180, 62, 24, 12, 0.3, PI - 0.3, 0), arc(180, 100, 38, 18, 0.3, PI - 0.3, 0), arc(180, 136, 56, 18, 0.3, PI - 0.3, 0),
  ],
  guitar: () => [
    { hue: 1, pts: Array.from({ length: 61 }, (_, i) => { const a = (i / 60) * 2 * PI; const r = 40 + 11 * Math.cos(2 * a) + 8 * Math.cos(a); const x = Math.cos(a) * r; const y = Math.sin(a) * r * 0.86; return [126 + x * 0.82 + y * 0.57 - 4, 128 - x * -0.57 + y * 0.82] }) },
    arc(134, 122, 12, 12, 0, 2 * PI, 0), line(0, [150, 106], [246, 34]), line(0, [158, 114], [254, 42]), line(0, [246, 34], [262, 14], [276, 30], [254, 42]), line(0, [100, 136], [116, 154]), line(1, [292, 110], [292, 72], [318, 64], [318, 102]), arc(286, 112, 7, 5, 0, 2 * PI, 1), arc(312, 104, 7, 5, 0, 2 * PI, 1),
  ],
  // Rows of hills in perspective
  hills: () => {
    const h = (x: number, j: number) => Math.sin(x * 0.028 + j * 0.9) * 13 + Math.sin(x * 0.011 - j * 0.6) * 12
    return Array.from({ length: 6 }, (_, j): Line => ({ hue: j % 2 ? 1 : 0, pts: Array.from({ length: 41 }, (_, i) => { const x = 180 + (i - 20) * (5.2 + j * 0.7); return [x, 46 + j * 25 + h(x, j) * (0.5 + j * 0.12)] }) }))
  },
}
/** Dots at the same distance along every stroke. */
function along(lines: Line[], step: number) {
  const out: number[] = []
  for (const { pts, hue } of lines) {
    let left = 0
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      const d = Math.hypot(x1 - x0, y1 - y0)
      for (; left < d; left += step) out.push((x0 + ((x1 - x0) * left) / d) * K, (y0 + ((y1 - y0) * left) / d) * K, hue)
      left -= d
    }
  }
  return out
}

/** Where each drone goes and its color, as r, g, b. Drones that are not needed switch their light off. */
interface Goal { at: Float32Array; col: Float32Array; lit: number }
const WHITE = new THREE.Color(0.52, 0.62, 0.72)
function formation(f: Frame, n: number): Goal {
  // x, y, r, g, b for every lit drone
  let on: number[] = []
  const tint = new THREE.Color(f.color)
  const dot = (x: number, y: number, hue: number) => { const c = hue ? tint : WHITE; on.push(x, y, c.r, c.g, c.b) }
  const text = (x0: number, w: number, s: string, from: number) => {
    pad.g.clearRect(0, 0, CW, CH)
    const step = Math.max(from, paint(s, x0, w))
    return { step, data: pad.g.getImageData(0, 0, CW, CH).data }
  }
  if (f.kind === 'shape') {
    const lines = SHAPES[f.shape]()
    const raw: number[] = []
    for (let step = 1.6; ; step += 0.2) {
      raw.length = 0
      raw.push(...along(lines, step))
      if (raw.length / 3 <= n) break
    }
    for (let i = 0; i < raw.length; i += 3) dot(raw[i], raw[i + 1], raw[i + 2])
  } else if (f.kind === 'text') {
    let { step, data } = text(0, CW, f.text, 2)
    for (; ; step++) {
      on = []
      for (let y = step >> 1; y < CH; y += step) for (let x = 0; x < CW; x += step) if (data[(y * CW + x) * 4 + 3] > 120) dot(x, y, 1)
      if (on.length / 5 <= n) break
    }
  } else {
    // The picture fills a square; any words go to its right
    const side = CH - 12
    const ox = f.text ? 8 : (CW - side) / 2
    const words = f.text ? text(side + 16, CW - side - 20, f.text, 2) : null
    for (let step = 2; ; step++) {
      on = []
      const cells = Math.floor(side / step)
      const g = small.g
      small.canvas.width = small.canvas.height = cells
      g.fillStyle = '#000'
      g.fillRect(0, 0, cells, cells)
      const k = Math.min(cells / f.img.width, cells / f.img.height)
      g.drawImage(f.img, (cells - f.img.width * k) / 2, (cells - f.img.height * k) / 2, f.img.width * k, f.img.height * k)
      const px = g.getImageData(0, 0, cells, cells).data
      for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
          const q = (j * cells + i) * 4
          const r = px[q] / 255
          const gg = px[q + 1] / 255
          const b = px[q + 2] / 255
          // Black stays dark: a drone with its light off is the sky behind it
          if (0.3 * r + 0.59 * gg + 0.11 * b < 0.09) continue
          // Canvas pixels are sRGB; convert to linear light before feeding the additive drone shader.
          // Capping the linear output keeps bright logos from blooming into the neighboring words.
          on.push(ox + (i + 0.5) * step, 6 + (j + 0.5) * step, srgbLinear(r) * 0.72, srgbLinear(gg) * 0.72, srgbLinear(b) * 0.72)
        }
      }
      if (words) for (let y = step >> 1; y < CH; y += step) for (let x = side + 16; x < CW; x += step) if (words.data[(y * CW + x) * 4 + 3] > 120) dot(x, y, 0)
      if (on.length / 5 <= n) break
    }
  }
  const lit = on.length / 5
  const at = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const j = (i % Math.max(1, lit)) * 5
    at[i * 3] = ((on[j] ?? CW / 2) - CW / 2) * SCALE
    at[i * 3 + 1] = (CH / 2 - (on[j + 1] ?? CH / 2)) * SCALE
    col.set([on[j + 2] ?? tint.r, on[j + 3] ?? tint.g, on[j + 4] ?? tint.b], i * 3)
  }
  return { at, col, lit }
}

/** Decoded pictures, by URL or data URL. Null while loading or if it failed, so the words fly alone. */
const pics = new Map<string, HTMLImageElement | null | 'wait'>()
function pic(src: string): HTMLImageElement | null {
  const v = pics.get(src)
  if (v === undefined) {
    pics.set(src, 'wait')
    void loadLogo(src).then((img) => pics.set(src, img))
    return null
  }
  return v === 'wait' ? null : v
}

/** A clear logo made for a white board would be dark on dark up there, so its dark parts are lit up. */
const lifted = new WeakMap<HTMLImageElement, HTMLCanvasElement>()
function skyLogo(img: HTMLImageElement): HTMLCanvasElement {
  const old = lifted.get(img)
  if (old) return old
  const { canvas, g } = makeCanvas(CH, Math.max(1, Math.round((CH * img.height) / img.width)), true)
  g.drawImage(img, 0, 0, canvas.width, canvas.height)
  const d = g.getImageData(0, 0, canvas.width, canvas.height)
  const px = d.data
  let solid = 0
  for (let i = 3; i < px.length; i += 4) if (px[i] > 250) solid++
  // One with its own background is shown as it is
  if (solid < (px.length / 4) * 0.97) {
    for (let i = 0; i < px.length; i += 4) {
      const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255
      if (l < 0.5) for (let j = 0; j < 3; j++) px[i + j] += (255 - px[i + j]) * Math.min(1, (1 - l / 0.5) * 1.25)
    }
    g.putImageData(d, 0, 0)
  }
  lifted.set(img, canvas)
  return canvas
}
function sponsorFrame(color: string): { key: string; frame: Frame } {
  const s = useBiz.getState().sponsor
  const url = sponsorLogo(s)
  const img = url ? pic(url) : null
  const text = sponsorSky(s)
  if (img) return { key: `m${url}${text}`, frame: { kind: 'image', img: skyLogo(img), text, color } }
  return { key: `m${text}`, frame: { kind: 'text', text, color } }
}

/** A paid super chat wins; otherwise the show loops, with pro ads in between. Same clock, same show for everyone. */
export function currentFrame(now: number): { key: string; frame: Frame; voice?: { id: number; text: string } } {
  // The New Year hour: the drones fly only the greetings, one after another. Super chats, ads, the sponsor and the usual show wait outside.
  if (newYearShow(now)) {
    const i = newYearDroneFrame(now)
    return { key: `ny${i}`, frame: NEW_YEAR_DRONE_FRAMES[i] }
  }
  const sc = get().supers.find((x) => now >= x.startAt && now < x.startAt + x.seconds * 1000)
  if (sc) {
    const tier = SUPER_TIERS.find((t) => t.id === sc.tier)!
    const img = sc.img ? pic(sc.img) : null
    const voice = tier.voice ? { id: sc.id, text: `${sc.name} says: ${sc.text}` } : undefined
    if (img) return { key: `s${sc.id}i`, frame: { kind: 'image', img, text: sc.text, color: tier.color }, voice }
    return { key: `s${sc.id}`, frame: { kind: 'text', text: sc.text, color: tier.color }, voice }
  }
  const stalls = get().stalls
  const pro = useBiz.getState().ads.filter((a) => a.tier === 'pro' && now >= a.from && now < a.until && AD_TIERS.some((t) => t.id === a.tier && t.drones))
    .map((a) => ({ a, s: stalls.find((x) => x.n === a.n) })).filter((x) => x.s)
  const slot = droneSlot(now, DRONE_FRAME_MS, DRONE_SEQUENCE.length, pro.length)
  if ('show' in slot) {
    const f = DRONE_SEQUENCE[slot.show]
    return f.kind === 'sponsor' ? sponsorFrame(f.color) : { key: `p${slot.show}`, frame: f }
  }
  const { a, s } = pro[slot.ad]
  const color = s!.color
  const text = a.text ? `${s!.name}. ${a.text}` : s!.name
  const img = s!.logo ? pic(s!.logo) : null
  if (img) return { key: `a${a.id}i`, frame: { kind: 'image', img, text, color } }
  return { key: `a${a.id}`, frame: { kind: 'text', text, color } }
}

/** Reads a voice super chat out once, when it takes off. */
const spoken = new Set<number>()
function speak(v: { id: number; text: string }) {
  if (spoken.has(v.id) || !('speechSynthesis' in window)) return
  spoken.add(v.id)
  const u = new SpeechSynthesisUtterance(v.text)
  u.lang = 'en-IN'
  u.rate = 0.95
  u.volume = Math.max(0, Math.min(1, get().volume / 100))
  if (u.volume > 0) speechSynthesis.speak(u)
}

/** The slowest one is within a centimetre of its place by then. */
const SETTLE_S = 6

export function Drones() {
  const quality = useStore((s) => s.quality)
  const n = FLEET[quality]
  const key = useRef('')
  const goal = useRef<Goal | null>(null)
  const pts = useMemo(() => {
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) pos.set([((i % 60) - 30) * 0.7, -20, (Math.floor(i / 60) - 8) * 0.7], i * 3)
    const seed = new Float32Array(n).map(() => Math.random())
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    g.setAttribute('col', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
    g.setAttribute('on', new THREE.BufferAttribute(new Float32Array(n), 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute float seed, on; attribute vec3 col; uniform float t, px; varying float k; varying vec3 c; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(200. / -mv.z, 1.4, 4.5) * px * step(.02, on); c = col; k = (.9 + .1 * sin(t * 5. + seed * 40.)) * on; }`,
      fragmentShader: 'varying float k; varying vec3 c; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.18, 0., d) * .25), smoothstep(.92, .55, d) * k); }',
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    key.current = ''
    return p
  }, [n])
  const group = useRef<THREE.Group>(null!)
  const moved = useRef(0)
  useFrame(({ clock, camera, gl, size }, dt) => {
    const now = serverNow()
    const cur = currentFrame(now)
    if (cur.key !== key.current) {
      key.current = cur.key
      goal.current = formation(cur.frame, n)
      moved.current = 0
      if (cur.voice) speak(cur.voice)
    }
    const a = pts.geometry.attributes.position as THREE.BufferAttribute
    const arr = a.array as Float32Array
    const seed = pts.geometry.attributes.seed.array as Float32Array
    const { at: g, col, lit } = goal.current!
    const tone = pts.geometry.attributes.col as THREE.BufferAttribute
    const c = tone.array as Float32Array
    const on = pts.geometry.attributes.on as THREE.BufferAttribute
    // Once they are all in place they stay there until the next picture
    if (moved.current < SETTLE_S) for (let i = 0; i < n; i++) {
      const k = 1 - Math.exp(-dt * (1.6 + seed[i] * 2.2))
      for (let j = 0; j < 3; j++) {
        arr[i * 3 + j] += (g[i * 3 + j] - arr[i * 3 + j]) * k
        c[i * 3 + j] += (col[i * 3 + j] - c[i * 3 + j]) * k
      }
      on.array[i] += ((i < lit ? 1 : 0) - on.array[i]) * k
    }
    if (moved.current < SETTLE_S) a.needsUpdate = on.needsUpdate = tone.needsUpdate = true
    moved.current += dt
    const u = (pts.material as THREE.ShaderMaterial).uniforms
    u.t.value = clock.elapsedTime
    u.px.value = gl.getPixelRatio() * Math.max(0.4, Math.min(1.3, size.height / 800))
    // Low over the west market stalls by the park gate, where everyone can see them without looking up.
    // They turn to face whoever is watching, so the text reads from the street, the plaza and the park.
    const at = group.current.position
    at.y = DRONES.y + Math.sin(clock.elapsedTime * 0.4) * 0.5
    group.current.rotation.y = droneFace.ry = Math.atan2(camera.position.x - at.x, camera.position.z - at.z)
  })
  return <group ref={group} position={[DRONES.x, DRONES.y, DRONES.z]} scale={DRONES.k}><primitive object={pts} /></group>
}
