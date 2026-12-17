import { useFrame } from '@react-three/fiber'
import { DRONE_FRAME_MS, DRONE_SEQUENCE, type DroneFrame, SUPER_TIERS } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { serverNow } from '../lib/runtime.ts'
import { get } from '../lib/store.ts'
import { FONT, makeCanvas, wrap } from './prims.tsx'

const CW = 360
const CH = 200
/** Canvas pixels to metres. */
const SCALE = 0.12
const pad = makeCanvas(CW, CH, true)

function paint(f: DroneFrame) {
  const g = pad.g
  g.clearRect(0, 0, CW, CH)
  g.fillStyle = '#fff'
  if (f.kind === 'text') {
    // Narrow lines keep the message readable on a phone held upright
    let size = 74
    let lines: string[] = []
    for (; size > 18; size -= 2) {
      g.font = `600 ${size}px ${FONT}`
      lines = wrap(g, f.text, 290)
      if (lines.length * size <= CH - 8 && lines.every((l) => g.measureText(l).width <= 340)) break
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach((l, i) => g.fillText(l, CW / 2, CH / 2 + (i - (lines.length - 1) / 2) * size))
    // Small letters need drones closer together to stay readable
    return Math.max(3, Math.min(7, Math.round(size / 9.5)))
  }
  return 0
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
      for (; left < d; left += step) out.push(x0 + ((x1 - x0) * left) / d, y0 + ((y1 - y0) * left) / d, hue)
      left -= d
    }
  }
  return out
}

/** Where each drone goes, and whether it shines white (0) or in color (1). Drones that are not needed switch their light off. */
function formation(f: DroneFrame, n: number): { at: Float32Array; hue: Float32Array; lit: number } {
  let on: number[] = []
  if (f.kind === 'shape') {
    const lines = SHAPES[f.shape]()
    for (let step = 5.6; ; step += 0.4) if ((on = along(lines, step)).length / 3 <= n) break
  } else {
    let step = paint(f)
    const { data } = pad.g.getImageData(0, 0, CW, CH)
    for (; ; step++) {
      on = []
      for (let y = step >> 1; y < CH; y += step) for (let x = 0; x < CW; x += step) if (data[(y * CW + x) * 4 + 3] > 120) on.push(x, y, 1)
      if (on.length / 3 <= n) break
    }
  }
  const lit = on.length / 3
  const at = new Float32Array(n * 3)
  const hue = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const j = (i % Math.max(1, lit)) * 3
    at[i * 3] = ((on[j] ?? CW / 2) - CW / 2) * SCALE
    at[i * 3 + 1] = (CH / 2 - (on[j + 1] ?? CH / 2)) * SCALE
    hue[i] = on[j + 2] ?? 1
  }
  return { at, hue, lit }
}

/** A paid super chat wins; otherwise the advertiser sequence loops. Same clock, same show for everyone. */
export function currentFrame(now: number): { key: string; frame: DroneFrame } {
  const sc = get().supers.find((x) => now >= x.startAt && now < x.startAt + x.seconds * 1000)
  if (sc) return { key: `s${sc.id}`, frame: { kind: 'text', text: sc.text, color: SUPER_TIERS.find((t) => t.id === sc.tier)!.color } }
  const i = Math.floor(now / DRONE_FRAME_MS) % DRONE_SEQUENCE.length
  return { key: `p${i}`, frame: DRONE_SEQUENCE[i] }
}

export function Drones() {
  const n = 620
  const key = useRef('')
  const goal = useRef<ReturnType<typeof formation> | null>(null)
  const color = useMemo(() => new THREE.Color('#ffb84d'), [])
  const pts = useMemo(() => {
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) pos.set([((i % 50) - 25) * 0.8, -14, (Math.floor(i / 50) - 10) * 0.8], i * 3)
    const seed = new Float32Array(n).map(() => Math.random())
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    g.setAttribute('hue', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
    g.setAttribute('on', new THREE.BufferAttribute(new Float32Array(n), 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#ffb84d') }, t: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute float seed, on, hue; uniform float t, px; varying float k, w; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(640. / -mv.z, 4., 18.) * px * step(.02, on); w = hue; k = (.8 + .2 * sin(t * 5. + seed * 40.)) * on; }`,
      fragmentShader: 'uniform vec3 c; varying float k, w; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(mix(vec3(.86, .94, 1.), c, w), vec3(1.), smoothstep(.45, 0., d)), smoothstep(1., .1, d) * k); }',
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    key.current = ''
    return p
  }, [n])
  const group = useRef<THREE.Group>(null!)
  useFrame(({ clock, camera, gl, size }, dt) => {
    const now = serverNow()
    const cur = currentFrame(now)
    if (cur.key !== key.current) {
      key.current = cur.key
      goal.current = formation(cur.frame, n)
      color.set(cur.frame.color)
    }
    const a = pts.geometry.attributes.position as THREE.BufferAttribute
    const arr = a.array as Float32Array
    const seed = pts.geometry.attributes.seed.array as Float32Array
    const { at: g, hue, lit } = goal.current!
    const tone = pts.geometry.attributes.hue as THREE.BufferAttribute
    const on = pts.geometry.attributes.on as THREE.BufferAttribute
    for (let i = 0; i < n; i++) {
      const k = 1 - Math.exp(-dt * (1.6 + seed[i] * 2.2))
      for (let j = 0; j < 3; j++) arr[i * 3 + j] += (g[i * 3 + j] - arr[i * 3 + j]) * k
      tone.array[i] += (hue[i] - tone.array[i]) * k
      on.array[i] += ((i < lit ? 1 : 0) - on.array[i]) * k
    }
    a.needsUpdate = on.needsUpdate = tone.needsUpdate = true
    const u = (pts.material as THREE.ShaderMaterial).uniforms
    ;(u.c.value as THREE.Color).lerp(color, 1 - Math.exp(-3 * dt))
    u.t.value = clock.elapsedTime
    u.px.value = gl.getPixelRatio() * Math.max(0.4, Math.min(1.3, size.height / 800))
    // Turn to face whoever is watching, so the text reads from every side of the ground
    // and fly on the far side of the stage from them, so nobody has to look straight up
    const at = group.current.position
    at.z += ((camera.position.z < -20 ? 30 : -42) - at.z) * (1 - Math.exp(-0.8 * dt))
    // Stay just above the sign on the roof as seen from here, climbing as you walk up to the stage
    const from = camera.position.z - 5
    const clear = from > 8 ? camera.position.y + ((25 - camera.position.y) / from) * (camera.position.z - at.z) + 11 : 46
    at.y += (Math.max(46, Math.min(74, clear)) + Math.sin(clock.elapsedTime * 0.4) * 0.6 - at.y) * (1 - Math.exp(-1.5 * dt))
    group.current.rotation.y = Math.atan2(camera.position.x, camera.position.z - at.z)
  })
  return <group ref={group} position={[0, 47, -40]}><primitive object={pts} /></group>
}
