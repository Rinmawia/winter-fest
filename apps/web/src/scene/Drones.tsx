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
  g.fillStyle = g.strokeStyle = '#fff'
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
  g.save()
  g.translate(CW / 2, CH / 2)
  if (f.shape === 'tree') {
    for (const [y, w, h] of [[-90, 44, 62], [-52, 66, 68], [-8, 88, 72]]) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(w, y + h)
      g.lineTo(-w, y + h)
      g.fill()
    }
    g.fillRect(-12, 64, 24, 30)
  } else if (f.shape === 'snowflake') {
    g.lineWidth = 11
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3)
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(0, -92)
      g.moveTo(-26, -78)
      g.lineTo(0, -52)
      g.lineTo(26, -78)
      g.stroke()
    }
  } else if (f.shape === 'heart') {
    g.beginPath()
    g.moveTo(0, 80)
    g.bezierCurveTo(-130, -10, -70, -110, 0, -45)
    g.bezierCurveTo(70, -110, 130, -10, 0, 80)
    g.fill()
  } else {
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 38 : 92
      g.lineTo(Math.sin((i * Math.PI) / 5) * r, -Math.cos((i * Math.PI) / 5) * r)
    }
    g.fill()
  }
  g.restore()
  return f.shape === 'snowflake' ? 8 : 10
}

/** Formation slots on an even, open grid. Drones the picture does not need switch their light off. */
function formation(f: DroneFrame, n: number): { at: Float32Array; lit: number } {
  let step = paint(f)
  const { data } = pad.g.getImageData(0, 0, CW, CH)
  const on: number[] = []
  for (; ; step++) {
    on.length = 0
    let row = 0
    for (let y = step >> 1; y < CH; y += step, row++)
      for (let x = (row % 2) * (f.kind === 'shape' && f.shape !== 'snowflake' ? step / 2 : 0); x < CW; x += step) if (data[(y * CW + Math.floor(x)) * 4 + 3] > 120) on.push(x, y)
    if (on.length / 2 <= n) break
  }
  const lit = on.length / 2
  const at = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const j = (i % Math.max(1, lit)) * 2
    at[i * 3] = ((on[j] ?? CW / 2) - CW / 2) * SCALE
    at[i * 3 + 1] = (CH / 2 - (on[j + 1] ?? CH / 2)) * SCALE
  }
  return { at, lit }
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
    g.setAttribute('on', new THREE.BufferAttribute(new Float32Array(n), 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#ffb84d') }, t: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute float seed, on; uniform float t, px; varying float k; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(640. / -mv.z, 4., 18.) * px * step(.02, on); k = (.8 + .2 * sin(t * 5. + seed * 40.)) * on; }`,
      fragmentShader: 'uniform vec3 c; varying float k; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.45, 0., d)), smoothstep(1., .1, d) * k); }',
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
    const { at: g, lit } = goal.current!
    const on = pts.geometry.attributes.on as THREE.BufferAttribute
    for (let i = 0; i < n; i++) {
      const k = 1 - Math.exp(-dt * (1.6 + seed[i] * 2.2))
      for (let j = 0; j < 3; j++) arr[i * 3 + j] += (g[i * 3 + j] - arr[i * 3 + j]) * k
      on.array[i] += ((i < lit ? 1 : 0) - on.array[i]) * k
    }
    a.needsUpdate = on.needsUpdate = true
    const u = (pts.material as THREE.ShaderMaterial).uniforms
    ;(u.c.value as THREE.Color).lerp(color, 1 - Math.exp(-3 * dt))
    u.t.value = clock.elapsedTime
    u.px.value = gl.getPixelRatio() * Math.max(0.4, Math.min(1.3, size.height / 800))
    // Turn to face whoever is watching, so the text reads from every side of the ground
    // and fly on the far side of the stage from them, so nobody has to look straight up
    const at = group.current.position
    at.z += ((camera.position.z < -20 ? 20 : -36) - at.z) * (1 - Math.exp(-0.8 * dt))
    // Climb as you walk up to the stage, to stay clear of the truss
    const near = Math.max(0, Math.min(15, (52 - Math.hypot(camera.position.x, camera.position.z)) * 0.5))
    at.y += (35 + near + Math.sin(clock.elapsedTime * 0.4) * 0.6 - at.y) * (1 - Math.exp(-1.5 * dt))
    group.current.rotation.y = Math.atan2(camera.position.x, camera.position.z - at.z)
  })
  return <group ref={group} position={[0, 32, -36]}><primitive object={pts} /></group>
}
