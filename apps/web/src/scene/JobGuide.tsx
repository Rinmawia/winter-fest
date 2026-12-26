import { JOBS } from '@winter-fest/shared'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { ahead, floorAt, guide, marker, stepGuide } from '../lib/jobs.ts'
import { cam, me } from '../lib/runtime.ts'
import { isBare, useStore } from '../lib/store.ts'
import { FONT, makeCanvas } from './prims.tsx'

const TONES = { you: { bg: '#ffffff', fg: '#0c211c' }, work: { bg: '#ffc400', fg: '#231a00' } }
/** Chevrons on the ground: how many, how far apart, and how fast they run ahead. */
const TRAIL = { n: 22, gap: 1.7, from: 1.6, speed: 3.4 }
/** Marks further off than this are drawn at this distance, in the same direction, so fog and the far plane never eat them. */
const FAR = 70

/** A pill with words, and the triangle under it that points down at somebody. */
function pill(text: string, tone: keyof typeof TONES) {
  const probe = makeCanvas(1, 1).g
  probe.font = `800 40px ${FONT}`
  const w = Math.ceil(Math.min(440, probe.measureText(text).width)) + 60
  const h = 118
  const { g, tex } = makeCanvas(w, h, false, true)
  const { bg, fg } = TONES[tone]
  g.fillStyle = bg
  g.shadowColor = 'rgba(0,0,0,.45)'
  g.shadowBlur = 8
  g.beginPath()
  g.roundRect(8, 6, w - 16, 66, 33)
  g.fill()
  g.beginPath()
  g.moveTo(w / 2 - 24, 80)
  g.lineTo(w / 2 + 24, 80)
  g.lineTo(w / 2, 112)
  g.closePath()
  g.fill()
  g.shadowBlur = 0
  g.fillStyle = fg
  g.font = `800 40px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, w / 2, 41, w - 44)
  return { tex, w, h }
}
function Marker() {
  const [now, setNow] = useState<{ text: string; tone: keyof typeof TONES } | null>(null)
  const ref = useRef<THREE.Sprite>(null!)
  const art = useMemo(() => (now ? pill(now.text, now.tone) : null), [now])
  useEffect(() => () => art?.tex.dispose(), [art])
  useFrame(({ camera, clock }) => {
    const m = marker()
    if (m?.text !== now?.text || m?.tone !== now?.tone) setNow(m && { text: m.text, tone: m.tone })
    const s = ref.current
    if (!s) return
    s.visible = !!m && !!art && !cam.booth && !cam.photo
    if (!m || !art) return
    s.position.set(m.x, m.y + 0.12 * Math.sin(clock.elapsedTime * 4), m.z)
    const d = s.position.distanceTo(camera.position)
    if (d > FAR) s.position.sub(camera.position).multiplyScalar(FAR / d).add(camera.position)
    // The same size on screen from afar, and never bigger than a person up close
    const k = 0.0052 * Math.max(1, Math.min(d, FAR) / 9)
    s.scale.set(art.w * k, art.h * k, 1)
  })
  return (
    <sprite ref={ref} center={[0.5, 0]} renderOrder={20} raycast={() => null}>
      <spriteMaterial key={art?.tex.uuid} map={art?.tex ?? null} transparent depthTest={false} depthWrite={false} fog={false} toneMapped={false} />
    </sprite>
  )
}

const flat = (pts: [number, number][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s }
/** A chevron lying on the ground, its tip towards +z. */
const CHEVRON = new THREE.ShapeGeometry(flat([[0, 0.42], [0.5, -0.08], [0.5, -0.42], [0, 0.08], [-0.5, -0.42], [-0.5, -0.08]])).rotateX(Math.PI / 2)
/** The arrow over the rider's head, its tip towards +z. */
const ARROW = new THREE.ExtrudeGeometry(flat([[0, 0.62], [0.42, 0.08], [0.17, 0.08], [0.17, -0.5], [-0.17, -0.5], [-0.17, 0.08], [-0.42, 0.08]]), { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).translate(0, 0, -0.07).rotateX(Math.PI / 2)

/** For riders and for your own directions: chevrons on the ground along the way, an arrow overhead, and a ring where to stop. */
function Lead() {
  const trail = useRef<THREE.InstancedMesh>(null!)
  const dial = useRef<THREE.Group>(null!)
  const arrow = useRef<THREE.Mesh>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const o = useMemo(() => new THREE.Object3D(), [])
  const c = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }, dt) => {
    stepGuide(performance.now())
    const t = clock.elapsedTime
    const on = guide.pts.length > 0 && !cam.photo && !cam.booth
    trail.current.visible = dial.current.visible = ring.current.visible = on
    if (!on) return
    let n = 0
    for (let i = 0; i < TRAIL.n; i++) {
      const d = TRAIL.from + i * TRAIL.gap + ((t * TRAIL.speed) % TRAIL.gap)
      if (d > guide.left - 1) break
      const p = ahead(d)
      const q = ahead(d + 0.5)
      if (!p || !q || (p.x === q.x && p.z === q.z)) break
      const y = floorAt(p.x, p.z)
      o.position.set(p.x, y + 0.07, p.z)
      o.lookAt(q.x, floorAt(q.x, q.z) + 0.07, q.z)
      // Small where they start and where they end, so none of them pops in
      o.scale.setScalar(0.9 * Math.min(1, (d - TRAIL.from) / 1.5 + 0.1, (TRAIL.from + TRAIL.n * TRAIL.gap - d) / 9))
      o.updateMatrix()
      trail.current.setMatrixAt(n, o.matrix)
      trail.current.setColorAt(n, c.set('#ffc400').lerp(WHITE, 0.5 + 0.5 * Math.sin(t * 6 - i * 0.7)))
      n++
    }
    trail.current.count = n
    trail.current.instanceMatrix.needsUpdate = true
    if (trail.current.instanceColor) trail.current.instanceColor.needsUpdate = true
    const to = ahead(7)!
    const a = arrow.current
    // Tipped up towards the camera like a compass, so it never lies edge on: ahead is up, behind is down
    dial.current.rotation.set(0.85, cam.yaw, 0, 'YXZ')
    dial.current.position.set(me.pos.x, me.pos.y + 2.75 + 0.06 * Math.sin(t * 5), me.pos.z)
    const want = Math.atan2(to.x - me.pos.x, to.z - me.pos.z) - cam.yaw
    const turn = Math.atan2(Math.sin(want - a.rotation.y), Math.cos(want - a.rotation.y))
    a.rotation.y += turn * (1 - Math.exp(-9 * dt))
    const w = guide.way!
    const end = guide.pts[guide.pts.length - 1]
    // The street comes round again, so the ring goes where the way ends
    const near = guide.left < 60 && Math.hypot(end.x - me.pos.x, end.z - me.pos.z) < 60
    ring.current.visible = near
    ring.current.position.set(end.x, floorAt(end.x, w.z) + 0.06, w.z)
    ring.current.scale.setScalar(JOBS.reach * (0.92 + 0.08 * Math.sin(t * 4)))
  })
  return (
    <>
      <instancedMesh ref={trail} args={[CHEVRON, undefined, TRAIL.n]} frustumCulled={false} renderOrder={3} raycast={() => null}>
        <meshBasicMaterial transparent opacity={0.85} side={THREE.DoubleSide} forceSinglePass depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <group ref={dial}>
        <mesh ref={arrow} geometry={ARROW} scale={0.85}><meshLambertMaterial color="#ffc400" emissive="#ffb000" emissiveIntensity={0.55} /></mesh>
      </group>
      <mesh ref={ring} rotation-x={-Math.PI / 2} renderOrder={2} raycast={() => null}>
        <ringGeometry args={[0.9, 1, 48]} />
        <meshBasicMaterial color="#ffc400" transparent opacity={0.8} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}
const WHITE = new THREE.Color('#ffffff')

/** Everything in the world that leads two people to each other during a job, or you to the spot you asked directions to. */
export function JobGuide() {
  const role = useStore((s) => s.job?.role)
  const goal = useStore((s) => s.goal !== null)
  const bare = useStore(isBare)
  return !bare && (role || goal) ? <><Marker />{(role === 'rider' || goal) && <Lead />}</> : null
}
