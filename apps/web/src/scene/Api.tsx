import { useFrame } from '@react-three/fiber'
import { API, HAIR_COLORS, ITEMS, SKINS, STOCK, TINTS, sanitizeLook } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { me } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { BODY } from './body.ts'
import { OPEN, SHUT, faceOf } from './face.ts'
import { Label } from './Players.tsx'
import { Bake, Ball, Box, Cone, Cyl, Sign, bakedMat, primOf } from './prims.tsx'
import { JOINT, limbsOf } from './wardrobe.ts'

/**
 * Api by the gate, from the photo and video Rin sent: rose bucket hat with a pale cord, checked red shirt, mustard skirt
 * and patterned leggings, on her blue chair with her crutch beside it. She fills a cone with two scoops,
 * holds it out, and starts the next one. She has her own knees, which the players' figure lacks, so only
 * the upper half of that figure is used here.
 */
const LOOK = sanitizeLook({
  skin: SKINS[3], head: 'round', tall: 8, wide: 11, headSize: 10, feet: 10, face: 'blush', brows: 'soft', eyes: 'smile', lips: 'smile', hair: 'buzz', beard: 'none', top: 'flannel', outer: 'none', bottom: 'slim', legs: 'none', shoes: 'loafer',
  hat: 'none', glasses: 'none', neck: 'none', ears: 'none', bag: 'none', back: 'none', colors: { hair: HAIR_COLORS[6], top: TINTS[14], bottom: TINTS[7], shoes: TINTS[6] },
})
const SCALE = 0.95
const CHAIR = '#1f5fd6'
const CHAIR_DARK = '#184cae'
/** Hips on the seat. The upper body hangs from here and leans forward. */
const HIP = { y: 0.56, z: 0.02 }
const SHOULDER = JOINT.shoulder - JOINT.hip
const ARM = -JOINT.hand
/** From the hand to the bowl of the scoop. */
const REACH = 0.2
/** The tub she scoops from, between her knees and the walk. */
const TUB = { x: -0.12, y: 0.5, z: 0.74 }

/** One round of work, in seconds: a scoop, onto the cone, another, onto the cone, then she offers it. */
const ROUND = 9.5
type P3 = readonly [number, number, number]
const IN_TUB: P3 = [TUB.x, TUB.y - 0.07, TUB.z]
const LIFTED: P3 = [-0.08, 0.92, 0.7]
const ON_CONE: P3 = [0.13, 1.0, 0.6]
const RIGHT: [number, P3][] = [
  [0, LIFTED], [0.5, IN_TUB], [2.2, IN_TUB], [2.8, LIFTED], [3.2, ON_CONE], [3.6, ON_CONE], [4.1, IN_TUB], [5.6, IN_TUB], [6.2, LIFTED], [6.6, ON_CONE], [7, ON_CONE], [7.5, [-0.24, 0.62, 0.62]], [9.1, [-0.24, 0.62, 0.62]], [ROUND, LIFTED],
]
/** The left hand, round the cone. */
const CONE_AT: P3 = [0.17, 0.8, 0.56]
const LEFT: [number, P3][] = [[0, CONE_AT], [7, CONE_AT], [7.6, [0.24, 0.98, 0.62]], [8.7, [0.24, 0.98, 0.62]], [9.1, [0.3, 0.62, 0.42]], [ROUND, CONE_AT]]
/** Leaning into the tub, and the head: down at the work, up at whoever is buying. */
const LEAN: [number, number][] = [[0, 0.24], [0.5, 0.46], [2.2, 0.46], [2.8, 0.28], [3.6, 0.28], [4.1, 0.46], [5.6, 0.46], [6.2, 0.28], [7, 0.24], [7.6, 0.12], [8.7, 0.12], [ROUND, 0.24]]
const NOD: [number, number][] = [[0, -0.08], [0.5, -0.14], [2.8, -0.08], [7, -0.08], [7.6, -0.18], [8.7, -0.18], [ROUND, -0.08]]

const smooth = (x: number) => x * x * (3 - 2 * x)
/** Which two keys `t` is between, and how far along. */
function between<T>(keys: readonly [number, T][], t: number): [T, T, number] {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++
  const [a, b] = [keys[i], keys[i + 1]]
  return [a[1], b[1], smooth(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))))]
}
const num = (keys: readonly [number, number][], t: number) => { const [a, b, k] = between(keys, t); return a + (b - a) * k }
const goal = new THREE.Vector3()
function along(keys: readonly [number, P3][], t: number) { const [a, b, k] = between(keys, t); return goal.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k) }
/** Points an arm, `len` long with what it holds, at a spot in Api's own frame, whatever the lean. */
function aim(arm: THREE.Object3D, side: number, to: THREE.Vector3, lean: number, len: number) {
  const y = to.y - HIP.y
  const z = to.z - HIP.z
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  to.set(to.x - side, y * c + z * s - SHOULDER, z * c - y * s)
  const d = to.length() || 1
  to.divideScalar(d)
  arm.rotation.set(Math.atan2(-to.z, -to.y), 0, Math.asin(to.x))
  arm.scale.y = Math.max(0.85, Math.min(1.25, d / len))
}

/**
 * Her own bucket hat, turned in one piece so the brim grows out of the crown: a soft rounded crown and a
 * wide brim that slopes down all round. In the head's frame, a little wider than deep, like the head.
 */
const HAT = '#d8415c'
const turned = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 36)
const Crown = primOf(turned([[0.272, 0.325], [0.268, 0.37], [0.258, 0.43], [0.242, 0.485], [0.215, 0.522], [0.17, 0.543], [0.09, 0.553], [0, 0.555]]))
const Brim = primOf(turned([[0.262, 0.33], [0.272, 0.326], [0.315, 0.302], [0.355, 0.276], [0.385, 0.253], [0.389, 0.246], [0.383, 0.242], [0.35, 0.264], [0.31, 0.29], [0.262, 0.316]]))
const Cord = primOf(new THREE.TorusGeometry(1, 0.03, 6, 36).rotateX(Math.PI / 2))
const hatAndHair = (
  <>
    <group rotation-x={-0.24} position={[0, 0.05, 0.045]} scale={[0.96, 0.9, 0.93]}>
      <Crown s={[1, 1, 1]} c={HAT} />
      <Brim s={[1, 1, 1]} c="#cc3a54" />
      {/* The pale cord round the crown, tied at the side, and two rows of stitches in the brim */}
      <Cord s={[0.274, 0.3, 0.274]} at={[0, 0.345, 0]} c="#f3d3d6" />
      <Ball s={[0.035, 0.03, 0.035]} at={[0.2, 0.345, 0.19]} c="#f3d3d6" />
      <Cord s={[0.318, 0.08, 0.318]} at={[0, 0.303, 0]} c="#b02e47" />
      <Cord s={[0.356, 0.08, 0.356]} at={[0, 0.278, 0]} c="#b02e47" />
    </group>
    {/* Silver hair, gathered low at the back */}
    <Ball s={[0.42, 0.26, 0.2]} at={[0, 0.2, -0.155]} c="#c9ccd6" />
    <Ball s={[0.17, 0.15, 0.13]} at={[0, 0.11, -0.25]} c="#bcc0cb" />
  </>
)

/** The pale and dark lines of her checked shirt, round a sleeve. */
const sleeveChecks = [0.07, 0.17, 0.27, 0.37].map((y, i) => <Cyl key={y} s={[0.158 - i * 0.012, 0.014, 0.158 - i * 0.012]} at={[0, -y, 0]} c={i % 2 ? '#5a1420' : '#f0dcdc'} />)

/** Everything that never moves: the chair, her legs, the crutch, the buckets and the cones on the ground. */
function Still() {
  const cones = (x: number, z: number, ry: number, c: string, pale: string, key: string) => (
    <group key={key} position={[x, 0.055, z]} rotation-y={ry}>
      {Array.from({ length: 9 }, (_, i) => <Cyl key={i} s={[0.1, 0.05, 0.1]} at={[0, 0, i * 0.05]} rotation-x={Math.PI / 2} c={i % 2 ? pale : c} />)}
    </group>
  )
  return (
    <>
      {/* The chair: a seat, four splayed legs, and a rounded back with slats */}
      <Box s={[0.5, 0.045, 0.48]} at={[0, 0.45, 0.02]} c={CHAIR} />
      <Box s={[0.52, 0.06, 0.05]} at={[0, 0.43, 0.25]} c={CHAIR_DARK} />
      {[1, -1].flatMap((x) => [1, -1].map((z) => <Box key={`${x}${z}`} s={[0.055, 0.46, 0.055]} at={[x * 0.24, 0.22, 0.02 + z * 0.23]} rotation-x={-z * 0.07} rotation-z={x * 0.07} c={CHAIR_DARK} />))}
      {[1, -1].map((x) => <Box key={x} s={[0.06, 0.5, 0.045]} at={[x * 0.225, 0.69, -0.25]} rotation-x={-0.14} c={CHAIR} />)}
      {[-0.1, 0, 0.1].map((x) => <Box key={x} s={[0.045, 0.46, 0.03]} at={[x, 0.68, -0.25]} rotation-x={-0.14} c={CHAIR} />)}
      <Box s={[0.44, 0.09, 0.045]} at={[0, 0.95, -0.287]} rotation-x={-0.14} c={CHAIR} />
      {[1, -1].map((x) => <Box key={x} s={[0.1, 0.09, 0.045]} at={[x * 0.2, 0.925, -0.283]} rotation-x={-0.14} rotation-z={-x * 0.7} c={CHAIR} />)}

      {/* Skirt over the lap and thighs, falling at the knees */}
      <Ball s={[0.46, 0.26, 0.4]} at={[0, 0.55, 0.04]} c="#c08a35" />
      {[1, -1].map((x) => (
        <group key={x}>
          <Cyl s={[0.21, 0.4, 0.2]} at={[x * 0.12, 0.55, 0.22]} rotation-x={Math.PI / 2} rotation-z={-x * 0.12} c="#c9933c" />
          <Ball s={[0.215, 0.2, 0.2]} at={[x * 0.145, 0.545, 0.41]} c="#c9933c" />
          <Cyl s={[0.21, 0.2, 0.19]} at={[x * 0.15, 0.42, 0.43]} c="#b9822f" />
          {/* Patterned leggings: cream with dark flecks */}
          <Cyl s={[0.125, 0.36, 0.125]} at={[x * 0.155, 0.25, 0.43]} c="#d9cfc0" />
          {Array.from({ length: 18 }, (_, i) => { const a = i * 2.4 + x; return <Ball key={i} s={[0.045, 0.03, 0.045]} at={[x * 0.155 + Math.sin(a) * 0.05, 0.11 + i * 0.0165, 0.43 + Math.cos(a) * 0.05]} c={i % 3 ? '#4a4038' : '#7a6a5a'} /> })}
          <Ball s={[0.13, 0.11, 0.25]} at={[x * 0.16, 0.055, 0.49]} c="#6b2f33" />
        </group>
      ))}
      <Ball s={[0.5, 0.24, 0.62]} at={[0, 0.555, 0.2]} c="#c9933c" />
      <Cyl s={[0.5, 0.26, 0.26]} at={[0, 0.44, 0.38]} c="#c9933c" />
      <Cyl s={[0.52, 0.03, 0.28]} at={[0, 0.315, 0.38]} c="#a87428" />
      {[-0.16, -0.05, 0.06, 0.17].map((x) => <Cyl key={x} s={[0.02, 0.24, 0.02]} at={[x, 0.44, 0.38 + Math.sqrt(1 - (x / 0.25) ** 2) * 0.128]} c="#b07d2d" />)}

      {/* Her crutch, leaning on the chair at her side: two rails, padded top, hand grip, one foot */}
      <group position={[0.5, 0, 0.12]} rotation={[-0.2, 0, 0.16]}>
        {[1, -1].map((z) => <Cyl key={z} s={[0.028, 0.62, 0.028]} at={[0, 0.83, z * 0.055]} c="#d5dae2" />)}
        {[1, -1].map((z) => <Cyl key={`v${z}`} s={[0.028, 0.18, 0.028]} at={[0, 0.45, z * 0.03]} rotation-x={z * 0.34} c="#d5dae2" />)}
        <Cyl s={[0.032, 0.38, 0.032]} at={[0, 0.2, 0]} c="#c3c9d2" />
        <Cyl s={[0.05, 0.05, 0.05]} at={[0, 0.025, 0]} c="#2b2f36" />
        <Box s={[0.07, 0.07, 0.2]} at={[0, 1.16, 0]} c="#f4f2ec" />
        <Cyl s={[0.045, 0.13, 0.045]} at={[0, 0.78, 0]} rotation-x={Math.PI / 2} c="#f4f2ec" />
      </group>

      {/* The tub she scoops from: red and teal, tied round twice, open and full */}
      <Cyl s={[0.4, 0.14, 0.4]} at={[TUB.x, 0.07, TUB.z]} c="#a92f3a" />
      <Cyl s={[0.42, 0.24, 0.42]} at={[TUB.x, 0.26, TUB.z]} c="#1f8a85" />
      <Cyl s={[0.44, 0.09, 0.44]} at={[TUB.x, 0.42, TUB.z]} c="#a92f3a" />
      {[0.16, 0.34].map((y) => <Cyl key={y} s={[0.435, 0.02, 0.435]} at={[TUB.x, y, TUB.z]} c="#20242b" />)}
      <Cyl s={[0.46, 0.035, 0.46]} at={[TUB.x, 0.475, TUB.z]} c="#f4f2ec" />
      <Cyl s={[0.39, 0.012, 0.39]} at={[TUB.x, 0.492, TUB.z]} c="#ffd9e4" />
      {[[-0.08, 0.05], [0.07, -0.06], [0.04, 0.09]].map(([x, z], i) => <Ball key={i} s={[0.15, 0.05, 0.13]} at={[TUB.x + x, 0.496, TUB.z + z]} c={i % 2 ? '#fff3f6' : '#ffc4d4'} />)}
      {/* Orange wafer cones standing against it */}
      {[0, 1].map((k) => <group key={k} position={[TUB.x - 0.25 - k * 0.05, 0.2, TUB.z + 0.02 + k * 0.1]} rotation-z={0.12 + k * 0.05}>{Array.from({ length: 7 }, (_, i) => <Cyl key={i} s={[0.09, 0.05, 0.09]} at={[0, i * 0.055, 0]} c={i % 2 ? '#ffb27a' : '#f0692a'} />)}</group>)}

      {/* The blue bucket with its lid */}
      <Cyl s={[0.36, 0.38, 0.36]} at={[0.62, 0.19, 0.66]} c="#2436c9" />
      <Cyl s={[0.4, 0.05, 0.4]} at={[0.62, 0.39, 0.66]} c="#2f45e6" />
      <Cyl s={[0.3, 0.05, 0.3]} at={[0.62, 0.43, 0.66]} c="#2436c9" />
      <Box s={[0.2, 0.05, 0.045]} at={[0.62, 0.475, 0.66]} c="#3b52f0" />
      <Box s={[0.14, 0.14, 0.02]} at={[0.62, 0.2, 0.838]} c="#f4f2ec" />

      {/* Her old green bag, and the sleeves of paper cones */}
      <Ball s={[0.46, 0.22, 0.42]} at={[-0.5, 0.1, 1.08]} c="#6f6a50" />
      <Ball s={[0.3, 0.2, 0.28]} at={[-0.62, 0.15, 1.0]} c="#7d785c" />
      <Box s={[0.2, 0.05, 0.16]} at={[-0.42, 0.21, 1.1]} rotation-y={0.5} c="#5a563f" />
      {cones(0.02, 0.98, -0.25, '#8ed12f', '#e6f7c0', 'g1')}
      {cones(0.15, 1.0, -0.18, '#8ed12f', '#e6f7c0', 'g2')}
      {cones(0.29, 1.0, -0.08, '#e8356f', '#ffd0de', 'p1')}
      {cones(0.42, 1.02, 0.04, '#e8356f', '#ffd0de', 'p2')}

      {/* The little board's post */}
      <Cyl s={[0.05, 1.1, 0.05]} at={[-0.95, 0.55, 0.1]} c="#5a3c2a" />
      <Box s={[1, 0.62, 0.05]} at={[-0.95, 1.25, 0.1]} c="#5a3c2a" />
    </>
  )
}

export function Api() {
  const q = useStore((s) => s.quality)
  const geo = useMemo(() => limbsOf(LOOK), [q])
  useEffect(() => () => Object.values(geo).forEach((g) => g?.dispose()), [geo])
  const upper = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const face = useRef<THREE.Mesh>(null!)
  const armL = useRef<THREE.Group>(null!)
  const armR = useRef<THREE.Group>(null!)
  const cone = useRef<THREE.Group>(null!)
  const load = useRef<THREE.Group>(null!)
  const one = useRef<THREE.Group>(null!)
  const two = useRef<THREE.Group>(null!)
  const side = JOINT.shoulderX * 1.01

  useFrame(({ clock }) => {
    // Too far to see her hands move
    if (Math.hypot(me.pos.x - API.x, me.pos.z - API.z) > 60) return
    const now = clock.elapsedTime
    const t = now % ROUND
    const lean = num(LEAN, t) + Math.sin(now * 1.5) * 0.008
    upper.current.rotation.x = lean
    const to = along(RIGHT, t)
    // Working the scoop round the tub
    const digging = (t > 0.5 && t < 2.2) || (t > 4.1 && t < 5.6)
    if (digging) { const a = (t > 4 ? t - 4.1 : t - 0.5) * 5.2; to.x += Math.sin(a) * 0.09; to.z += (Math.cos(a) - 1) * 0.05; to.y += Math.sin(a * 2) * 0.012 }
    aim(armR.current, -side, to, lean, ARM + REACH)
    aim(armL.current, side, along(LEFT, t), lean, ARM)
    // The cone stays upright whatever the arm and the back do
    cone.current.quaternion.copy(upper.current.quaternion).multiply(armL.current.quaternion).invert()
    cone.current.scale.y = 1
    cone.current.visible = t < 8.85 || t > 9.3
    load.current.visible = (t > 2 && t < 3.4) || (t > 5.4 && t < 6.8)
    const pop = (at: number) => (t < at || t > 8.85 ? 0.0001 : Math.min(1, 0.4 + (t - at) * 4))
    one.current.scale.setScalar(pop(3.4))
    two.current.scale.setScalar(pop(6.8))
    head.current.rotation.x = num(NOD, t)
    // Looking up, she turns to you if you are in front of her
    const dx = me.pos.x - API.x
    const dz = me.pos.z - API.z
    const d = Math.hypot(dx, dz)
    const turn = Math.atan2(dx, dz) - API.ry
    const yaw = d < 7 && Math.abs(turn) < 1.2 ? Math.max(-0.7, Math.min(0.7, turn)) : 0
    const up = t > 7 && t < 9 ? smooth(Math.min(1, (t - 7) / 0.6, (9 - t) / 0.4)) : 0
    head.current.rotation.y = yaw * up + (1 - up) * -0.08
    face.current.geometry = ((now * 0.27) % 1 > 0.965 ? SHUT : OPEN)[LOOK.head]
  })

  const limb = (l: 'torso' | 'head' | 'armL' | 'armR') => geo[l] && <mesh geometry={geo[l]} material={bakedMat} />
  return (
    <group position={[API.x, 0, API.z]} rotation-y={API.ry} scale={SCALE} userData={{ whole: 1.2 }}>
      <Bake k="api"><Still /></Bake>
      <Sign text="Api Sipisial" sub={`${ITEMS[API.item].name.split(' ').slice(2).join(' ')} · ${STOCK[API.item].price} coins`} w={0.92} h={0.54} bg="#8a1c3b" fg="#ffe3ec" at={[-0.95, 1.25, 0.13]} />
      <group ref={upper} position={[0, HIP.y, HIP.z]} rotation-x={0.24}>
        <group position-y={-JOINT.hip}>{limb('torso')}</group>
        <group ref={armL} position={[side, SHOULDER, 0]} scale={BODY.limb}>
          {limb('armL')}
          <Bake k="checks">{sleeveChecks}</Bake>
          <group ref={cone} position={[0, JOINT.hand - 0.02, 0.02]}>
            <Bake k="cone"><Cone s={[0.12, 0.24, 0.12]} at={[0, 0.06, 0]} rotation-x={Math.PI} c="#8ed12f" /><Cyl s={[0.13, 0.03, 0.13]} at={[0, 0.175, 0]} c="#c9f07a" /></Bake>
            <group ref={one} position-y={0.22}><Bake k="one"><Ball s={[0.145, 0.13, 0.145]} c="#fff3f6" /></Bake></group>
            <group ref={two} position-y={0.31}><Bake k="two"><Ball s={[0.125, 0.12, 0.125]} c="#ffb3c9" /></Bake></group>
          </group>
        </group>
        <group ref={armR} position={[-side, SHOULDER, 0]} scale={BODY.limb}>
          {limb('armR')}
          <Bake k="checks">{sleeveChecks}</Bake>
          {/* The scoop carries on from the hand */}
          <group position={[0, JOINT.hand, 0]}>
            <Bake k="scoop"><Cyl s={[0.03, 0.2, 0.03]} at={[0, -0.07, 0]} c="#d5dae2" /><Ball s={[0.11, 0.07, 0.11]} at={[0, -REACH + 0.01, 0]} c="#c3c9d2" /></Bake>
            <group ref={load} visible={false} position={[0, -REACH - 0.02, 0.02]}><Bake k="load"><Ball s={[0.13, 0.12, 0.13]} c="#ffd9e4" /></Bake></group>
          </group>
        </group>
        <group ref={head} position={[0, JOINT.neck - JOINT.hip, 0]} scale={BODY.head}>
          {limb('head')}
          <Bake k="hat">{hatAndHair}</Bake>
          <mesh ref={face} geometry={OPEN[LOOK.head]} material={faceOf(LOOK)} />
        </group>
      </group>
      <Label person text="Api" y={1.8} />
    </group>
  )
}
