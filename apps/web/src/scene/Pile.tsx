import { useFrame } from '@react-three/fiber'
import { Anim, DEFAULT_LOOK, PILE, RN_LAP, RN_RISE, TINTS, lapsTo, sanitizeLook } from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { streetHidden } from './Areas.tsx'
import { reach } from '../lib/farSight.ts'
import { HEAP, PILE_Y, SELLER } from '../lib/pile.ts'
import { newPose, serverNow } from '../lib/runtime.ts'
import { Avatar } from './Avatar.tsx'
import { Label } from './Players.tsx'
import { Bake, Ball, Box, Cyl, fitText, makeCanvas } from './prims.tsx'

/** The heap of secondhand clothes in Ramhlun North and the one who sells them. Players dig in it, see ui/Pile.tsx. */

function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}
const HIGH = 1.15
type V3 = [number, number, number]
type Kind = 'shirt' | 'trousers' | 'folded' | 'scarf' | 'socks'
interface Cloth { kind: Kind; at: V3; turn: V3; c: string; c2: string }
/** Every piece lies flat on the heap where it landed, some have slid down onto the sheet. */
const CLOTHES: Cloth[] = (() => {
  const r = rng(4242)
  r()
  const tint = () => TINTS[Math.floor(r() * TINTS.length)]
  const kinds: Kind[] = ['shirt', 'shirt', 'shirt', 'trousers', 'trousers', 'folded', 'scarf', 'socks']
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const n = new THREE.Vector3()
  const e = new THREE.Euler()
  return Array.from({ length: 84 }, (_, i): Cloth => {
    const loose = i >= 72
    const a = i * 2.39996 + r() * 0.5
    // Even over the heap from its top down
    const k = loose ? 1 : Math.sqrt((i + 0.5) / 72)
    const out = loose ? 1.08 + r() * 0.22 : k
    const x = Math.cos(a) * out * HEAP.r
    const z = Math.sin(a) * out * HEAP.r * 0.94
    const y = loose ? 0.09 : HIGH * (1 - k * k) ** 0.8 + 0.05
    if (loose) n.set(0, 1, 0)
    else n.set(Math.cos(a) * k * 0.95, 0.72, Math.sin(a) * k * 0.95).normalize()
    q.setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, r() * Math.PI * 2))
    e.setFromQuaternion(q)
    return { kind: kinds[Math.floor(r() * kinds.length)], at: [x, y, z], turn: [e.x + (r() - 0.5) * 0.3, e.y, e.z + (r() - 0.5) * 0.3], c: tint(), c2: tint() }
  })
})()

/** A shirt lying on its back, arms out. Hung up it is the same one on its edge. */
const Shirt = ({ c, c2 }: { c: string; c2: string }) => (
  <>
    <Box s={[0.5, 0.09, 0.62]} c={c} />
    <Box s={[0.42, 0.075, 0.17]} at={[0.38, -0.03, -0.17]} rotation={[0, -0.5, -0.24]} c={c} />
    <Box s={[0.42, 0.075, 0.17]} at={[-0.38, -0.03, -0.17]} rotation={[0, 0.5, 0.24]} c={c} />
    <Box s={[0.2, 0.1, 0.07]} at={[0, 0.005, -0.29]} c={c2} />
    <Box s={[0.51, 0.095, 0.08]} at={[0, 0, 0.12]} c={c2} />
  </>
)
function Piece({ p }: { p: Cloth }) {
  return (
    <group position={p.at} rotation={p.turn}>
      {p.kind === 'shirt' ? <Shirt c={p.c} c2={p.c2} />
        : p.kind === 'trousers' ? <><Box s={[0.42, 0.09, 0.24]} at={[0, 0, -0.32]} c={p.c} /><Box s={[0.19, 0.08, 0.66]} at={[0.13, -0.02, 0.08]} rotation={[-0.08, 0.14, 0]} c={p.c} /><Box s={[0.19, 0.08, 0.66]} at={[-0.13, -0.02, 0.08]} rotation={[-0.08, -0.1, 0]} c={p.c} /></>
        : p.kind === 'folded' ? <><Box s={[0.46, 0.08, 0.36]} at={[0, 0.02, 0]} c={p.c} /><Box s={[0.44, 0.07, 0.34]} at={[0.02, 0.095, 0.01]} c={p.c2} /></>
        : p.kind === 'scarf' ? <><Box s={[0.17, 0.06, 0.95]} c={p.c} /><Box s={[0.175, 0.065, 0.12]} at={[0, 0, 0.34]} c={p.c2} /><Box s={[0.175, 0.065, 0.12]} at={[0, 0, -0.34]} c={p.c2} /></>
        : <><Ball s={[0.24, 0.15, 0.2]} at={[0, 0.04, 0]} c={p.c} /><Ball s={[0.22, 0.14, 0.19]} at={[0.2, 0.03, 0.1]} c={p.c2} /></>}
    </group>
  )
}

const LOOK = sanitizeLook({
  ...DEFAULT_LOOK, hair: 'bun', lips: 'laugh', top: 'turtle', outer: 'cardigan', bottom: 'wide', shoes: 'sneaker', hat: 'none', glasses: 'none', neck: 'scarf', bag: 'beltbag',
  colors: { ...DEFAULT_LOOK.colors, top: '#f4f2ec', outer: '#c83313', bottom: '#1f2d4d', neck: '#f2bf2f', bag: '#1b1c20' },
})
/** What the seller does, one after the other: waves people over, shouts, and points at the heap. */
const CALLS = [
  { say: 'Helamah sale', anim: Anim.wave, ry: Math.PI },
  { say: 'Sale Sale Sale', anim: Anim.call, ry: Math.PI },
  { say: 'Secondhand', anim: Anim.offer, ry: Math.PI / 2 + 0.25 },
] as const
const CALL_MS = 3400
const FAR = 70

export function SecondhandPile() {
  const root = useRef<THREE.Group>(null!)
  const seller = useRef<THREE.Group>(null!)
  const pose = useMemo(() => newPose(Anim.wave), [])
  const [call, setCall] = useState(0)
  const sign = useMemo(() => {
    const c = makeCanvas(768, 160)
    c.g.fillStyle = '#ffe14d'
    c.g.fillRect(0, 0, 768, 160)
    c.g.fillStyle = '#c81e2b'
    fitText(c.g, 'SECONDHAND SALE', 384, 84, 720, 120, 96)
    c.tex.needsUpdate = true
    return c.tex
  }, [])
  useEffect(() => () => sign.dispose(), [sign])
  useFrame(({ camera }, dt) => {
    const eye = camera.position
    const laps = lapsTo(PILE.x, eye.x)
    const g = root.current
    g.position.set(PILE.x + laps * RN_LAP, PILE_Y - laps * RN_RISE, PILE.z)
    g.visible = !streetHidden(eye) && Math.hypot(g.position.x - eye.x, PILE.z - eye.z) < reach(FAR)
    if (!g.visible) return
    const now = Math.floor(serverNow() / CALL_MS) % CALLS.length
    if (now !== call) setCall(now)
    pose.anim = CALLS[now].anim
    const s = seller.current
    s.rotation.y += (CALLS[now].ry - s.rotation.y) * (1 - Math.exp(-7 * dt))
  }, -4)
  const { w, d } = PILE
  return (
    <group ref={root}>
      <Bake>
        {/* The sheet it all lies on */}
        <Box s={[w - 0.6, 0.03, d - 0.1]} at={[0.2, 0.03, 0]} c="#2c5f8a" />
        {[-1, 1].map((k) => <Box key={k} s={[w - 0.6, 0.035, 0.12]} at={[0.2, 0.035, (k * (d - 0.4)) / 2]} c="#e8eef4" />)}
        <group position={[HEAP.x, 0, HEAP.z]}>
          <Ball s={[HEAP.r * 1.9, HIGH * 1.9, HEAP.r * 1.8]} c="#3a2f3f" />
          {CLOTHES.map((p, i) => <Piece key={i} p={p} />)}
        </group>
        {/* A rail behind it with the better ones, and a board over the rail */}
        {[-1, 1].map((k) => <Cyl key={k} s={[0.07, 2.3, 0.07]} at={[HEAP.x + k * 1.75, 1.15, d / 2 - 0.1]} c="#c9d0d6" />)}
        <Cyl s={[0.05, 3.5, 0.05]} at={[HEAP.x, 1.62, d / 2 - 0.1]} rotation-z={Math.PI / 2} c="#c9d0d6" />
        {[2, 14, 18, 9, 16, 11].map((c, i) => <group key={i} position={[HEAP.x - 1.35 + i * 0.54, 1.24, d / 2 - 0.1]} rotation={[Math.PI / 2, 0, 0]} scale={0.86}><group rotation-z={0.9}><Shirt c={TINTS[c]} c2={TINTS[(c + 7) % TINTS.length]} /></group></group>)}
        <Box s={[3.3, 0.72, 0.05]} at={[HEAP.x, 2.18, d / 2 - 0.08]} c="#c81e2b" />
      </Bake>
      <mesh position={[HEAP.x, 2.18, d / 2 - 0.115]} rotation-y={Math.PI}><planeGeometry args={[3.16, 0.6]} /><meshBasicMaterial map={sign} /></mesh>
      <group ref={seller} position={[SELLER.x, 0.05, SELLER.z]} rotation-y={Math.PI}>
        <Avatar look={LOOK} pose={pose} hold={null} />
        <Label text={CALLS[call].say} bubble y={2.25} />
      </group>
    </group>
  )
}
