import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Bouquet, type FlowerItem, type SingleFlower, isSingle } from '@winter-fest/shared'
import { Ball, Cone, Cyl, primOf } from './prims.tsx'

/** A petal one metre long and wide, lying along +z from the origin. Its tip bends up, or down below zero. Seen from both sides. */
function petal(bend: number) {
  const top = new THREE.PlaneGeometry(1, 1, 2, 3)
  const p = top.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5
    const x = p.getX(i) * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)))
    // Cupped across, like a spoon
    p.setXYZ(i, x, bend * t * t + Math.abs(x) * 0.35, t)
  }
  const under = top.clone()
  const idx = under.getIndex()!
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a) }
  // PlaneGeometry faces +z with y up, which lying down along +z is the underside
  top.computeVertexNormals()
  under.computeVertexNormals()
  return mergeGeometries([top, under])
}
const Petal = primOf(petal(0.35))
const Falling = primOf(petal(-0.45))
const GREEN = '#3f8a2e'

/** Petals round the middle. `up` is how steeply they stand, `out` how far from the middle they start. */
function Ring({ n, w, len, up, c, out = 0, y = 0, turn = 0, falling }: { n: number; w: number; len: number; up: number; c: string; out?: number; y?: number; turn?: number; falling?: boolean }) {
  const P = falling ? Falling : Petal
  return <>{Array.from({ length: n }, (_, i) => <group key={i} rotation-y={turn + (i / n) * Math.PI * 2}><group position={[0, y, out]} rotation-x={-up}><P s={[w, len, len]} c={c} /></group></group>)}</>
}

/** The flower itself, facing up from the end of its stem. `few` leaves out what a bouquet hides anyway. */
function Head({ kind, c, few }: { kind: SingleFlower; c?: string; few?: boolean }) {
  switch (kind) {
    case 'rose': return <><Ring n={5} w={0.1} len={0.085} up={0.55} c={c ?? '#b3122a'} out={0.01} />{!few && <Ring n={5} w={0.085} len={0.08} up={1} c={c ?? '#c9182f'} out={0.012} y={0.01} turn={0.6} />}<Ring n={3} w={0.07} len={0.075} up={1.35} c={c ?? '#dd2a40'} out={0.014} y={0.015} turn={0.3} /><Ball s={[0.045, 0.07, 0.045]} at={[0, 0.045, 0]} c={c ?? '#a00f24'} /></>
    case 'tulip': return <>{[0, 1].map((k) => <Ring key={k} n={3} w={0.085} len={0.13} up={1.3} c={c ?? (k ? '#a355c9' : '#8b3fb5')} out={0.026 - k * 0.006} turn={k * 1.05} />)}<Ball s={[0.06, 0.05, 0.06]} at={[0, 0.012, 0]} c={c ?? '#8b3fb5'} /></>
    case 'lily': return <><Ring n={3} w={0.06} len={0.15} up={0.75} c={c ?? '#fbf7f2'} falling /><Ring n={3} w={0.075} len={0.14} up={0.85} c={c ?? '#fdeef2'} turn={1.05} falling />{(few ? [0, 2] : [0, 1, 2, 3, 4]).map((i) => <group key={i} rotation-y={i * 1.257}><group rotation-x={0.32}><Cyl s={[0.006, 0.1, 0.006]} at={[0, 0.05, 0]} c="#cfe3a0" /><Ball s={[0.014, 0.014, 0.026]} at={[0, 0.1, 0]} c="#c8651b" /></group></group>)}</>
    case 'sunflower': return <><Ring n={few ? 11 : 14} w={0.05} len={0.095} up={0.2} c="#f7b916" out={0.05} />{!few && <Ring n={14} w={0.045} len={0.08} up={0.42} c="#ffd03a" out={0.05} y={0.004} turn={0.22} />}<Cyl s={[0.135, 0.024, 0.135]} at={[0, 0.008, 0]} c="#4a2a14" /><Ball s={[0.08, 0.03, 0.08]} at={[0, 0.02, 0]} c="#6b4020" /></>
    case 'daisy': return <><Ring n={few ? 8 : 11} w={0.034} len={0.065} up={0.15} c={c ?? '#fdfdf8'} out={0.018} /><Ball s={[0.05, 0.03, 0.05]} at={[0, 0.01, 0]} c="#ffc928" /></>
    case 'carnation': return <>{[[7, 0.25, 0.075], [6, 0.7, 0.07], [5, 1.1, 0.065]].slice(few ? 1 : 0).map(([n, up, len], k) => <Ring key={k} n={n} w={0.066} len={len} up={up} c={c ?? ['#ef7fa4', '#f591b2', '#f9a9c3'][k]} y={k * 0.012} turn={k * 0.5} />)}<Cyl s={[0.034, 0.05, 0.034]} at={[0, -0.015, 0]} c={GREEN} /></>
    // Red Vanda: five narrow scarlet petals round an orange lip
    case 'senhri': return <><Ring n={5} w={0.034} len={0.055} up={0.2} c={c ?? '#d92b1c'} /><Ball s={[0.02, 0.02, 0.024]} at={[0, 0.008, 0]} c="#ffb02e" /></>
  }
}
/** Where a stem ends in the hand, and how long it is above that. */
const FOOT = -0.12
const Stem = ({ top }: { top: number }) => <><Cyl s={[0.014, top - FOOT, 0.014]} at={[0, (top + FOOT) / 2, 0]} c={GREEN} />{[[0.1, 0.5], [0.17, 3.4]].map(([y, a]) => <group key={y} position={[0, y, 0]} rotation-y={a}><group rotation-x={-0.7}><Petal s={[0.05, 0.1, 0.13]} c="#4f9a3a" /></group></group>)}</>

/** How big each head is on its own stem, and how far it leans to whoever stands in front. */
const ALONE: Record<Exclude<SingleFlower, 'senhri'>, [size: number, lean: number]> = { rose: [1.05, 0.55], tulip: [1, 0.12], lily: [1.05, 0.75], sunflower: [1.1, 1], daisy: [1.15, 0.8], carnation: [1.05, 0.5] }
function Single({ kind }: { kind: SingleFlower }) {
  if (kind === 'senhri')
    return <><Stem top={0.46} />{[0, 1, 2, 3, 4, 5, 6].map((i) => <group key={i} position={[0, 0.23 + i * 0.04, 0]} rotation-y={(i % 3 - 1) * 1.1}><group position={[0, 0, 0.035]} rotation-x={1.15}><group scale={1.2 - i * 0.06}><Head kind="senhri" /></group></group></group>)}</>
  const [size, lean] = ALONE[kind]
  return <><Stem top={0.36} /><group position={[0, 0.355, 0]} rotation-x={lean}><group scale={size}><Head kind={kind} /></group></group></>
}

type Bloom = [kind: SingleFlower, c?: string]
const of = (kind: SingleFlower, colors: (string | undefined)[]): Bloom[] => colors.map((c) => [kind, c])
/** What is in each bouquet, the middle first, with its paper and its ribbon. */
const BUNCH: Record<Bouquet, { paper: string; ribbon: string; size: number; blooms: Bloom[] }> = {
  posy: { paper: '#dfeedd', ribbon: '#ff8fb3', size: 0.95, blooms: [['daisy'], ['carnation'], ['daisy'], ['carnation', '#fbd3df'], ['daisy'], ['carnation']] },
  tulipBunch: { paper: '#f6efe0', ribbon: '#8b3fb5', size: 1, blooms: of('tulip', ['#e23b4e', '#f7b916', '#a355c9', '#f58ab0', '#ff8a3c', '#fbf7f2', '#d7359a']) },
  sunflowerBunch: { paper: '#d8b98a', ribbon: '#3f6d9a', size: 0.85, blooms: of('sunflower', Array(5).fill(undefined)) },
  mixedBouquet: { paper: '#cfe6f2', ribbon: '#f2bf2f', size: 0.9, blooms: [['rose'], ['sunflower'], ['lily'], ['tulip'], ['daisy'], ['carnation'], ['rose', '#f7a9bd'], ['daisy']] },
  lilyBouquet: { paper: '#f3dfe8', ribbon: '#fbf7f2', size: 0.95, blooms: of('lily', [undefined, '#f7b3c8', undefined, '#f7b3c8', undefined, '#f7b3c8']) },
  roseBouquet: { paper: '#23262d', ribbon: '#d92b3c', size: 0.85, blooms: of('rose', Array(12).fill(undefined)) },
}
/** Where the blooms sit on the round top: one in the middle, then up to five around it, then the rest. */
function dome(n: number): { a: number; r: number; y: number; lean: number }[] {
  const inner = Math.min(n - 1, n > 9 ? 4 : n - 1)
  const outer = n - 1 - inner
  const wide = outer > 0
  return [{ a: 0, r: 0, y: 0.335, lean: 0.15 },
    ...Array.from({ length: inner }, (_, i) => ({ a: (i / inner) * Math.PI * 2, r: wide ? 0.072 : 0.098, y: wide ? 0.32 : 0.3, lean: wide ? 0.45 : 0.75 })),
    ...Array.from({ length: outer }, (_, i) => ({ a: ((i + 0.5) / outer) * Math.PI * 2, r: 0.135, y: 0.28, lean: 0.95 }))]
}
function Bunch({ kind }: { kind: Bouquet }) {
  const { paper, ribbon, size, blooms } = BUNCH[kind]
  return (
    <>
      <Cone s={[0.29, 0.36, 0.29]} at={[0, 0.09, 0]} rotation-x={Math.PI} c={paper} />
      <Cyl s={[0.05, 0.12, 0.05]} at={[0, -0.09, 0]} c={GREEN} />
      <Cyl s={[0.115, 0.035, 0.115]} at={[0, 0.03, 0]} c={ribbon} />
      {[-1, 1].map((k) => <group key={k} position={[0, 0.03, 0.055]} rotation-z={k * -1.2}><group rotation-x={-1.4}><Petal s={[0.05, 0.05, 0.085]} c={ribbon} /></group></group>)}
      {/* Leaves between the paper and the blooms */}
      <Ring n={8} w={0.09} len={0.1} up={0.4} c="#4f9a3a" out={0.105} y={0.215} />
      <Ball s={[0.22, 0.08, 0.22]} at={[0, 0.235, 0]} c="#356f29" />
      {dome(blooms.length).map(({ a, r, y, lean }, i) => (
        <group key={i} rotation-y={a}><group position={[0, y, r]} rotation-x={lean}><group scale={size}><Head kind={blooms[i][0]} c={blooms[i][1]} few /></group></group></group>
      ))}
    </>
  )
}
/** A flower or a bouquet in the hand: held by the stem at the origin, +y up and +z to the front. */
export const Flower = ({ item }: { item: FlowerItem }) => (isSingle(item) ? <Single kind={item} /> : <Bunch kind={item} />)
