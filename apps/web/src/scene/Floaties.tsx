import { useFrame } from '@react-three/fiber'
import { CRAFTS, type Craft, FLOATY_SLOTS, type FloatyItem, WATER, hill } from '@winter-fest/shared'
import { useRef } from 'react'
import * as THREE from 'three'
import { bobbing, craftNow } from '../lib/river.ts'
import { serverNow } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { HeldItem } from './Avatar.tsx'
import { Label } from './Players.tsx'
import { Kit } from './kit.ts'
import { bakedMat } from './prims.tsx'

/** Floaties on the river (Rin, 2026-12-28): air beds with a rail for drinks, and an island for four. All of one is one shape, so one draw call. */

/** The rails, the tubes one lies on, and the pillows. Neighbours on the river look different. */
const COLORS: [rail: string, a: string, b: string, pillow: string][] = [
  ['#ff5f86', '#ffd9e3', '#ff9db6', '#fff6f8'],
  ['#12a5b5', '#d3f6f6', '#6fd6dc', '#fffaf0'],
  ['#ff9a2e', '#fff0cf', '#ffc56e', '#fffaf0'],
  ['#7a68e0', '#e6e0ff', '#b0a4f5', '#fdfbff'],
]
/** An air tube along z, one metre long and one across, to be scaled. */
const tubes = new Map<number, THREE.BufferGeometry>()
function tubeOf(long: number, wide: number) {
  const k = Math.round((long / wide) * 4) / 4
  let g = tubes.get(k)
  if (!g) tubes.set(k, (g = new THREE.CapsuleGeometry(0.5, k - 1, 4, 12).rotateX(Math.PI / 2).scale(1, 1, 1 / k)))
  return g
}
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 20)
const SOFT = new THREE.SphereGeometry(0.5, 18, 10)
const m4 = new THREE.Matrix4()
const at4 = new THREE.Vector3()
const turn4 = new THREE.Quaternion()
const size4 = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

const shapes = new Map<string, THREE.BufferGeometry>()
function floatyShape(kind: FloatyItem, look: number): THREE.BufferGeometry {
  const key = `${kind}${look}`
  let g = shapes.get(key)
  if (g) return g
  const kit = new Kit()
  const { seats, long, wide } = CRAFTS[kind]
  const { cups, speaker } = FLOATY_SLOTS[kind]
  const [rail, a, b, pillow] = COLORS[look]
  const tube = (x: number, y: number, z: number, w: number, h: number, l: number, c: string, across = false) =>
    kit.add(tubeOf(l, w), m4.compose(at4.set(x, y, z), turn4.setFromAxisAngle(UP, across ? Math.PI / 2 : 0), size4.set(w, h, l)), c)
  const lay = (g: THREE.BufferGeometry, s: [number, number, number], x: number, y: number, z: number, c: string) => kit.add(g, m4.compose(at4.set(x, y, z), turn4.identity(), size4.set(...s)), c)
  const half = long / 2
  // Everything rests on a flat bottom, so that no water shows between the tubes
  lay(SOFT, [wide * 0.92, 0.2, long * 0.96], 0, -0.02, 0, b)
  // The rail with the slots, one on a single and one on either side of the others
  const sides = kind === 'floaty' ? [1] : [1, -1]
  const railX = cups[0][0]
  for (const s of sides) tube(s * railX, 0.09, 0, 0.44, 0.36, long * 0.98, rail)
  if (kind === 'floaty') tube(-wide / 2 + 0.12, 0.09, 0, 0.26, 0.3, long * 0.94, rail)
  // The bed: tubes lengthwise in two colors
  const [x0, x1] = kind === 'floaty' ? [-wide / 2 + 0.24, railX - 0.2] : [-railX + 0.2, railX - 0.2]
  const n = Math.round((x1 - x0) / 0.2)
  const w = (x1 - x0) / n
  const beds: [z: number, l: number][] = kind === 'floaty4' ? [[1.4, 1.9], [-1.4, 1.9]] : [[0, long * 0.93]]
  for (const [z, l] of beds) for (let i = 0; i < n; i++) tube(x0 + (i + 0.5) * w, 0.06, z, w * 1.12, 0.26, l, i % 2 ? b : a)
  // A tube across each end keeps the feet in
  for (const s of [1, -1]) tube(0, 0.08, s * (half - 0.13), 0.26, 0.29, wide * 0.8, rail, true)
  if (kind === 'floaty4') {
    // The heads meet round a little island for the speaker
    lay(ROUND, [0.82, 0.24, 0.82], 0, 0.12, 0, rail)
    lay(ROUND, [0.66, 0.03, 0.66], 0, 0.245, 0, a)
  }
  // Pillows under the heads, on both sides of a seam
  for (const [ahead, left, turn] of seats) {
    const z = ahead - Math.cos(turn ?? 0) * 1.62
    lay(SOFT, [0.68, 0.24, 0.42], left, 0.2, z, pillow)
    lay(SOFT, [0.7, 0.05, 0.44], left, 0.2, z, rail)
  }
  // Holders for drinks, and a flat place for the speaker
  for (const [x, y, z] of cups) { lay(ROUND, [0.25, 0.1, 0.25], x, y - 0.04, z, pillow); lay(ROUND, [0.19, 0.1, 0.19], x, y - 0.037, z, '#22303c') }
  if (kind !== 'floaty4') lay(ROUND, [0.38, 0.14, 0.38], speaker[0], speaker[1] - 0.07, speaker[2], pillow)
  shapes.set(key, (g = kit.done()))
  return g
}
/** The rope, one metre of it, and the little anchor at its end. */
let ropes: { rope: THREE.BufferGeometry; anchor: THREE.BufferGeometry } | null = null
function anchorShape() {
  if (ropes) return ropes
  const rope = new Kit()
  rope.put('ring', [0.035, 1, 0.035], [0, 0.5, 0], '#f2e6c8')
  const k = new Kit()
  k.bar([0, 0, 0], [0, 0.55, 0], 0.06, '#5a636e')
  k.bar([-0.16, 0.42, 0], [0.16, 0.42, 0], 0.045, '#5a636e')
  for (const s of [1, -1]) { k.bar([0, 0, 0], [s * 0.2, 0.08, 0], 0.06, '#5a636e'); k.bar([s * 0.2, 0.08, 0], [s * 0.25, 0.22, 0], 0.05, '#5a636e') }
  return (ropes = { rope: rope.done(), anchor: k.done() })
}
const from = new THREE.Vector3()
const down = new THREE.Vector3()

export function FloatyView({ craft }: { craft: Craft }) {
  const kind = craft.kind as FloatyItem
  const root = useRef<THREE.Group>(null!)
  const line = useRef<THREE.Mesh>(null!)
  const hook = useRef<THREE.Mesh>(null!)
  const { long } = CRAFTS[kind]
  const { cups } = FLOATY_SLOTS[kind]
  const owner = useStore((s) => Object.values(s.players).find((p) => p.tag === craft.owner)?.name)
  const shape = anchorShape()
  const label = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    const q = craftNow(craft)
    const b = bobbing(craft.id, serverNow())
    const g = root.current
    g.position.set(q.x, WATER + b.y, q.z)
    g.rotation.set(-b.pitch, q.ry, -b.roll, 'YXZ')
    // Right before the eyes its name would fill the screen
    if (label.current) label.current.visible = g.position.distanceTo(camera.position) > 4
    const held = !!craft.anchor
    line.current.visible = hook.current.visible = held
    if (!held) return
    // From the bow down to the bed of the river, a little ahead of where it was dropped
    const [x, z, ry] = craft.p
    const [ax, az] = [x + Math.sin(ry) * (long / 2 + 0.5), z + Math.cos(ry) * (long / 2 + 0.5)]
    const bed = Math.min(WATER - 0.8, hill(ax, az))
    hook.current.position.set(ax, bed, az)
    from.set(q.x + Math.sin(q.ry) * (long / 2 - 0.05), WATER + 0.1 + b.y, q.z + Math.cos(q.ry) * (long / 2 - 0.05))
    down.set(ax, bed + 0.5, az).sub(from)
    const far = down.length()
    line.current.position.copy(from)
    line.current.quaternion.setFromUnitVectors(UP, down.divideScalar(far))
    line.current.scale.set(1, far, 1)
  })
  return (
    <>
      <group ref={root}>
        <mesh geometry={floatyShape(kind, craft.id % COLORS.length)} material={bakedMat} />
        {craft.cargo?.map((x, i) => x && <group key={`${i}${x.item}`} position={[cups[i][0], cups[i][1] + 0.05, cups[i][2]]} scale={0.95}><HeldItem item={x.item} /></group>)}
        {!craft.crew.some(Boolean) && <group ref={label}><Label text={owner ? `${owner}'s floaty` : 'A floaty'} y={1.1} /></group>}
      </group>
      <mesh ref={line} geometry={shape.rope} material={bakedMat} visible={false} />
      <mesh ref={hook} geometry={shape.anchor} material={bakedMat} visible={false} />
    </>
  )
}
