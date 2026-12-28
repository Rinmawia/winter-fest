import { useFrame } from '@react-three/fiber'
import { COFFEE, onStove, type Brew, type CoffeeGear, type Table, coffeeReady, hill, stepOf } from '@winter-fest/shared'
import { useRef } from 'react'
import * as THREE from 'three'
import { isMine } from '../lib/camp.ts'
import { reach } from '../lib/farSight.ts'
import { serverNow } from '../lib/runtime.ts'
import { show, useLook } from './Areas.tsx'
import { kettleBody, once, sparkShape, steamMat } from './campShapes.ts'
import type { Kit } from './kit.ts'
import { Label } from './Players.tsx'
import { bakedMat } from './prims.tsx'

/** Coffee tables: the table itself is drawn with all other gear, see Stood in Camps.tsx, and what stands on it is one shape for each look it can have. The rules are in shared/coffee.ts. */
type V3 = [number, number, number]
/** How high the top of the table is, and where everything stands along it. */
const TOP = 0.5
const AT: Record<CoffeeGear, V3> = { kettle: [-0.36, TOP, 0], grinder: [-0.1, TOP, -0.12], mokaPot: [0.05, TOP, 0.09], pourOver: [0.2, TOP, -0.06], frenchPress: [0.39, TOP, 0.02] }
const [GLASS, STEEL, DARK, BROWN, BRASS] = ['#cfe6ee', '#c9d2da', '#2f3a46', '#3b2013', '#c9a24a']

/** A folding table of wooden slats on crossed legs, with a little gas stove at one end. It faces +z. */
export function tableShape() {
  return once('coffeeTable', (kit) => {
    for (let i = 0; i < 5; i++) kit.box([1.04, 0.026, 0.092], [0, TOP - 0.013, -0.2 + i * 0.1], i % 2 ? '#b98a55' : '#c4965f')
    for (const k of [-1, 1]) {
      kit.box([0.05, 0.03, 0.46], [k * 0.4, TOP - 0.04, 0], '#7a5230')
      kit.bar([k * 0.42, 0, 0.23], [k * 0.42, TOP - 0.04, -0.2], 0.034, '#7a5230', 0, true)
      kit.bar([k * 0.38, 0, -0.23], [k * 0.38, TOP - 0.04, 0.2], 0.034, '#7a5230', 0, true)
      kit.bar([-0.4, 0.1, k * 0.17], [0.4, 0.1, k * 0.17], 0.024, '#7a5230', 0, true)
    }
    const [x] = AT.kettle
    kit.put('cyl', [0.2, 0.035, 0.2], [x, TOP + 0.018, 0], DARK)
    kit.put('cyl', [0.09, 0.03, 0.09], [x, TOP + 0.045, 0], STEEL)
    for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.785; kit.bar([x + Math.cos(a) * 0.1, TOP + 0.02, Math.sin(a) * 0.1], [x + Math.cos(a) * 0.055, TOP + 0.082, Math.sin(a) * 0.055], 0.014, STEEL) }
    kit.put('dot', [0.035, 0.035, 0.035], [x, TOP + 0.02, 0.105], '#e5533b')
  })
}

/** Something round, by its outline from the foot up: how far out, and how high. */
const turned = (kit: Kit, [x, y, z]: V3, line: [number, number][], c: string) => {
  const g = new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(r, h)), 14)
  kit.add(g, new THREE.Matrix4().makeTranslation(x, y, z), c)
  g.dispose()
}
/** Coffee up to `full` of a straight glass. */
const filled = (kit: Kit, [x, y, z]: V3, r: number, from: number, high: number, full: number, c = BROWN) => { if (full > 0) kit.put('cyl', [r * 2, high * full, r * 2], [x, y + from + (high * full) / 2, z], c) }

const DRAW: Record<CoffeeGear, (kit: Kit, b: Brew | null) => void> = {
  kettle(kit, b) {
    // Off the stove while the moka pot is on it
    const [x, y, z] = onStove(b) ? [AT.mokaPot[0] - 0.02, TOP - 0.085, AT.mokaPot[2] + 0.01] : AT.kettle
    const old = kit.frame.m
    kit.frame.m = old.clone().multiply(new THREE.Matrix4().makeTranslation(x, y + 0.085 - 0.18 * 0.7, z)).multiply(new THREE.Matrix4().makeScale(0.7, 0.7, 0.7))
    kettleBody(kit)
    kit.frame.m = old
  },
  grinder(kit, b) {
    const [x, y, z] = AT.grinder
    kit.box([0.13, 0.12, 0.13], [x, y + 0.06, z], '#8a5a34')
    kit.box([0.145, 0.014, 0.145], [x, y + 0.007, z], '#6b4024')
    kit.box([0.145, 0.014, 0.145], [x, y + 0.122, z], '#6b4024')
    // Its drawer, a little open while there is coffee in it
    kit.box([0.09, 0.055, 0.02], [x, y + 0.05, z + (b && b.step === 2 ? 0.085 : 0.07)], '#6b4024')
    kit.put('dot', [0.02, 0.02, 0.02], [x, y + 0.05, z + (b && b.step === 2 ? 0.1 : 0.085)], BRASS)
    turned(kit, [x, y + 0.13, z], [[0.02, 0], [0.055, 0.015], [0.06, 0.045], [0.035, 0.07], [0.012, 0.075]], BRASS)
    kit.bar([x, y + 0.2, z], [x, y + 0.235, z], 0.012, STEEL)
    kit.bar([x, y + 0.235, z], [x - 0.07, y + 0.245, z + 0.07], 0.012, STEEL)
    kit.put('ball', [0.032, 0.045, 0.032], [x - 0.07, y + 0.265, z + 0.07], '#5a3520')
  },
  pourOver(kit, b) {
    const at = AT.pourOver
    const [x, y, z] = at
    const mine = b?.how === 'pourOver' ? b : null
    const full = !mine ? 0 : mine.cups ? mine.cups / COFFEE.cups : mine.step > 3 ? 0.15 : 0
    turned(kit, at, [[0, 0.002], [0.07, 0.002], [0.082, 0.03], [0.076, 0.08], [0.045, 0.12], [0.04, 0.14]], GLASS)
    // The coffee shows through the glass
    if (full) turned(kit, at, [[0.071, 0.001], [0.084, 0.03], [0.084 - 0.007 * full, 0.03 + 0.05 * full], [0, 0.031 + 0.05 * full]], BROWN)
    kit.put('cyl', [0.092, 0.02, 0.092], [x, y + 0.13, z], '#8a5a34')
    turned(kit, at, [[0.03, 0.14], [0.085, 0.225], [0.088, 0.23], [0.08, 0.224], [0.03, 0.15]], '#f7f5f0')
    kit.put('cyl', [0.12, 0.012, 0.12], [x, y + 0.146, z], '#f7f5f0')
    // The paper, folded over the edge, and the coffee in it
    turned(kit, at, [[0.078, 0.215], [0.086, 0.245], [0.076, 0.215]], '#e6d6b4')
    if (mine && mine.step > 2) kit.put('cyl', [0.15, 0.012, 0.15], [x, y + 0.214, z], mine.step > 3 ? BROWN : '#6b4024')
  },
  frenchPress(kit, b) {
    const at = AT.frenchPress
    const [x, y, z] = at
    const mine = b?.how === 'frenchPress' ? b : null
    const full = !mine ? 0 : mine.cups ? mine.cups / COFFEE.cups : mine.step > 2 ? 1 : 0
    kit.put('cyl', [0.12, 0.19, 0.12], [x, y + 0.105, z], GLASS)
    filled(kit, at, 0.0615, 0.012, 0.145, full)
    if (mine?.step === 2) filled(kit, at, 0.0615, 0.012, 0.03, 1, '#6b4024')
    for (const h of [0.012, 0.085, 0.165]) kit.put('ring', [0.128, 0.012, 0.128], [x, y + h, z], STEEL)
    for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.6; kit.bar([x + Math.cos(a) * 0.063, y, z + Math.sin(a) * 0.063], [x + Math.cos(a) * 0.063, y + 0.17, z + Math.sin(a) * 0.063], 0.01, STEEL) }
    kit.bar([x + 0.065, y + 0.165, z], [x + 0.115, y + 0.155, z], 0.018, DARK)
    kit.bar([x + 0.115, y + 0.155, z], [x + 0.11, y + 0.045, z], 0.02, DARK)
    kit.bar([x + 0.11, y + 0.045, z], [x + 0.065, y + 0.04, z], 0.018, DARK)
    kit.put('ball', [0.135, 0.045, 0.135], [x, y + 0.202, z], STEEL)
    // The plunger is up while the coffee steeps
    const up = mine && mine.step > 2 && !mine.cups ? 0.12 : 0.03
    kit.bar([x, y + 0.21, z], [x, y + 0.22 + up, z], 0.01, STEEL)
    kit.put('ball', [0.035, 0.035, 0.035], [x, y + 0.232 + up, z], DARK)
  },
  mokaPot(kit, b) {
    const mine = b?.how === 'mokaPot' ? b : null
    const [x, y, z] = onStove(b) ? [AT.kettle[0], TOP + 0.085, AT.kettle[2]] : AT.mokaPot
    const at: V3 = [x, y, z]
    const eight = (line: [number, number][], c: string, to = at) => { const g = new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(r, h)), 8).toNonIndexed(); g.computeVertexNormals(); kit.add(g, new THREE.Matrix4().makeTranslation(...to), c); g.dispose() }
    eight([[0, 0.001], [0.058, 0.001], [0.058, 0.01], [0.044, 0.085]], '#aab4be')
    kit.put('dot', [0.014, 0.014, 0.014], [x, y + 0.05, z + 0.052], BRASS)
    // In two parts until it is screwed together, the basket of coffee showing
    const open = mine && mine.step < 4 && !mine.cups
    if (open) { if (mine.step > 1) kit.put('cyl', [0.08, 0.012, 0.08], [x, y + 0.088, z], mine.step > 2 ? BROWN : '#6b4024') }
    const [tx, ty, tz]: V3 = open ? [x + 0.02, y - 0.09, z + 0.115] : at
    const top: V3 = [tx, ty, tz]
    eight([[0.047, 0.09], [0.047, 0.1], [0.04, 0.105], [0.056, 0.18], [0.05, 0.186], [0, 0.198]], STEEL, top)
    kit.put('dot', [0.024, 0.026, 0.024], [tx, ty + 0.208, tz], DARK)
    kit.bar([tx - 0.045, ty + 0.165, tz], [tx - 0.07, ty + 0.182, tz], 0.022, STEEL)
    kit.bar([tx + 0.052, ty + 0.178, tz], [tx + 0.098, ty + 0.175, tz], 0.014, DARK)
    kit.bar([tx + 0.098, ty + 0.175, tz], [tx + 0.086, ty + 0.105, tz], 0.017, DARK)
  },
}
const fire = (kit: Kit) => { const [x, y, z] = AT.kettle; for (let k = 0; k < 6; k++) { const a = k * 1.047; kit.put('cone', [0.022, 0.05, 0.022], [x + Math.cos(a) * 0.045, y + 0.065, z + Math.sin(a) * 0.045], '#5b9bff', 1) } }
const beans = (kit: Kit) => { kit.box([0.09, 0.13, 0.06], [-0.17, TOP + 0.065, 0.12], '#8a5a34', 0, { ry: 0.3 }); kit.box([0.06, 0.06, 0.064], [-0.17, TOP + 0.06, 0.12], '#f4e3b4', 0, { ry: 0.3 }) }
const setShape = (g: Table, flame: boolean) => {
  const { on, brew } = g.coffee
  return once(`coffee${on.join()}:${brew ? `${brew.how}${brew.step}:${brew.cups}` : ''}${flame}`, (kit) => { for (const x of on) DRAW[x](kit, brew); if (flame) fire(kit); if (brew && brew.step < 2) beans(kit) })
}

/** What stands on a coffee table, the steam over it, and whose it is. */
export function OnTable({ g }: { g: Table }) {
  const root = useRef<THREE.Group>(null!)
  const name = useRef<THREE.Group>(null!)
  const set = useRef<THREE.Mesh>(null)
  const water = useRef<THREE.Points>(null)
  const coffee = useRef<THREE.Points>(null)
  useLook((eye) => {
    const d = Math.hypot(eye.x - g.x, eye.z - g.z)
    show(root.current, d < reach(45))
    show(name.current, d < 7)
  })
  const { on, brew } = g.coffee
  useFrame(() => {
    if (!root.current.visible) return
    const now = serverNow()
    const making = !!brew && !!stepOf(brew) && brew.hot > 0
    if (set.current) set.current.geometry = setShape(g, onStove(brew) || (making && now < brew.hot))
    if (water.current) water.current.visible = making && now >= brew.hot
    if (coffee.current) coffee.current.visible = coffeeReady(brew, now)
  })
  const cups = brew?.cups ?? 0
  const pot = AT[brew?.how ?? 'pourOver']
  // The puffs leave the spout of a full sized kettle, so they are moved to where these are
  return (
    <group ref={root} position={[g.x, hill(g.x, g.z) - 0.02, g.z]}>
      <group rotation-y={g.ry}>
        {on.length > 0 && <mesh ref={set} geometry={setShape(g, false)} material={bakedMat} castShadow />}
        {on.includes('kettle') && <points ref={water} geometry={sparkShape} material={steamMat} position={[AT.kettle[0], TOP - 0.04, 0]} scale={0.7} renderOrder={3} visible={false} />}
        {cups > 0 && <points ref={coffee} geometry={sparkShape} material={steamMat} position={[pot[0] - 0.13, TOP + (brew?.how === 'mokaPot' ? -0.01 : 0.03), pot[2]]} scale={0.5} renderOrder={3} visible={false} />}
      </group>
      <group ref={name}><Label text={`${isMine(g) ? 'Your' : `${g.name}'s`} ${cups ? `coffee: ${cups}/${COFFEE.cups} cups` : 'coffee table'}`} y={1.02} /></group>
    </group>
  )
}
