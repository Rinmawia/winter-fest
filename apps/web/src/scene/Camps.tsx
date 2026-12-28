import { useFrame } from '@react-three/fiber'
import { CAMP, type Camp, FISH, type FishId, isBucket, GEAR_KINDS, POTS, type Pot, type PotItem, isPotGear, type Gear, carryOf, teaReady, type GearKind, STICKS, type Sleepers, TENTS, type TentDeco, TLANG, burning, dice, fireOf, hill, inTent, pileOf, roasted, GROWS, isBuilt, livable, materialCarry } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { farSight, reach } from '../lib/farSight.ts'
import { addTo, askIn, canBuild, mayDrink, openPot, dozing, freeBeds, inside, isMine, light, mayEnter, moveSpot, movingIt, placeMove, startMove, SAT_REACH, sitChair, sitterOn, sitting, sleepIn, onMat } from '../lib/camp.ts'
import { seat } from '../lib/fun.ts'
import { send } from '../lib/net.ts'
import { openBucket } from '../lib/river.ts'
import { ents, me, serverNow } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { get, set, useStore } from '../lib/store.ts'
import { show, useLook } from './Areas.tsx'
import type { Offer } from './Park.tsx'
import { Label } from './Players.tsx'
import { fishMat, fishShape } from './River.tsx'
import { Growing, shelterShape, shelterTop, stepName } from './Shelter.tsx'
import { Zzz } from './Zzz.tsx'
import { Kit } from './kit.ts'
import { bakedMat, glowDot } from './prims.tsx'

/**
 * Camps on Sakawrhmuituai Tlang: tents with their bonfires and firewood, and the twigs that lie around for them.
 * The rules are in shared/camp.ts. A fire is a handful of draws and has no lamp of its own: the one lamp that
 * follows you around shines at the nearest one, see NearLamp.
 */
type V3 = [number, number, number]
const { smoothstep } = THREE.MathUtils

const wordFor = (c: Camp) => (c.shelter ? 'shelter' : 'tent')
const CUT = { bamboo: 'Cut bamboo', leaves: 'Cut broad leaves', vine: 'Pull down a vine' } as const
/** The pots of Zupui around, also for whoever sits in a chair. */
function potOffers(offer: Offer, x: number, z: number) {
  // On a phone they are in the bar with all that is near your seat, see NearBar
  if (seat.on && (!sitting() || matchMedia('(pointer: coarse)').matches)) return
  for (const g of get().gear) {
    if (!isPotGear(g) || Math.hypot(g.x - x, g.z - z) > 5) continue
    const open = isMine(g) ? 'Your Zupui' : mayDrink(g) ? `Drink from ${g.name}'s Zupui` : `${g.name}'s Zupui`
    offer(g.x, g.z, seat.on ? SAT_REACH : 1.4, `pot${g.id}${open}`, open, () => openPot(g.id), hill(g.x, g.z) + 1.25)
  }
}
export function campOffers(offer: Offer, x: number, z: number) {
  const s = get()
  if (s.moving) {
    const at = moveSpot()
    if (at) offer(at.x, at.z, 9, `move${at.ok}`, at.ok ? 'Put it here' : 'No room here', placeMove, hill(at.x, at.z) + (s.moving.kind === 'tent' ? 2.6 : 1.4))
    return
  }
  if (seat.on?.kind === 'bed') {
    // Lying down you still look after your own tent, or as a guest after the fire in front of it
    const c = s.camps.find(inside)
    if (!c) return
    if (isMine(c)) offer(x, z, 1, `tent${c.id}`, `Your ${wordFor(c)}`, () => set({ modal: { k: 'tent', id: c.id } }), hill(c.x, c.z) + TENTS[c.size].h + 0.55)
    else if (c.ends) offer(x, z, 1, `fire${c.id}`, `${c.name}'s bonfire${burning(c, serverNow()) ? '' : ' is out'}`, () => set({ modal: { k: 'bonfire', id: c.id } }), hill(fireOf(c).x, fireOf(c).z) + 2)
    return
  }
  potOffers(offer, x, z)
  if (seat.on) {
    // One cannot step closer from a chair, so the tent and the fires are on offer from further away, for the E key.
    // On a phone these labels would lie under the bar with all of it, see NearBar
    if (sitting() && !matchMedia('(pointer: coarse)').matches) for (const c of s.camps.filter(livable)) {
      const f = fireOf(c)
      if (c.ends) offer(f.x, f.z, SAT_REACH, `fire${c.id}`, `${isMine(c) ? 'Your' : `${c.name}'s`} bonfire${burning(c, serverNow()) ? '' : ' is out'}`, () => set({ modal: { k: 'bonfire', id: c.id } }), hill(f.x, f.z) + 2)
      else if (isMine(c)) offer(f.x, f.z, SAT_REACH, `fire${c.id}`, 'Light a bonfire here', () => light(c), hill(f.x, f.z) + 1.4)
      if (isMine(c)) offer(c.x, c.z, SAT_REACH, `tent${c.id}`, `Your ${wordFor(c)}`, () => set({ modal: { k: 'tent', id: c.id } }), hill(c.x, c.z) + TENTS[c.size].h + 0.55)
    }
    return
  }
  const now = serverNow()
  for (const c of s.camps) {
    if (Math.hypot(c.x - x, c.z - z) > 8) continue
    const mine = isMine(c)
    const f = fireOf(c)
    const { w, h, l } = TENTS[c.size]
    // From the nearest point along the tent, so that whoever lies in it does not go first
    const t = inTent(c, 0, Math.max(-l, Math.min(l, (x - c.x) * Math.sin(c.ry) + (z - c.z) * Math.cos(c.ry))))
    if (c.shelter && !isBuilt(c.shelter)) {
      const y = hill(c.x, c.z) + shelterTop(c.shelter) + 0.55
      if (canBuild(c)) offer(t.x, t.z, w + 1.4, `build${c.id}`, `Build: ${stepName(c.shelter).toLowerCase()}`, () => addTo(c), y)
      else offer(t.x, t.z, w + 1.4, `site${c.id}`, `See what ${mine ? 'your' : `${c.name}'s`} shelter needs`, () => set({ modal: { k: 'tent', id: c.id } }), y)
      continue
    }
    if (mine) offer(t.x, t.z, w + 1.2, `tent${c.id}`, `Your ${wordFor(c)}`, () => set({ modal: { k: 'tent', id: c.id } }), hill(c.x, c.z) + h + 0.55)
    else if (!mayEnter(c)) offer(t.x, t.z, w + 1.2, `tent${c.id}`, c.shut ? `${c.name}'s ${wordFor(c)} is closed` : `Ask ${c.name} to let you in`, () => askIn(c), hill(c.x, c.z) + h + 0.55)
    else if (freeBeds(c).length) offer(t.x, t.z, w + 1.2, `tent${c.id}`, `Lie down in ${c.name}'s ${wordFor(c)}`, () => sleepIn(c), hill(c.x, c.z) + h + 0.55)
    if (mine && s.stock.sticks && c.wood < CAMP.stack) {
      const p = pileOf(c)
      offer(p.x, p.z, 1.5, `pile${c.id}`, 'Stack your firewood here', () => send({ t: 'camp', id: c.id, do: 'stack' }), hill(p.x, p.z) + 1.1)
    }
    if (c.ends) offer(f.x, f.z, 2.4, `fire${c.id}`, `${mine ? 'Your' : `${c.name}'s`} bonfire${burning(c, now) ? '' : ' is out'}`, () => set({ modal: { k: 'bonfire', id: c.id } }), hill(f.x, f.z) + 2)
    else if (mine || s.stock.fireStarter) offer(f.x, f.z, 1.6, `fire${c.id}`, mine ? 'Light a bonfire here' : `Light a bonfire for ${c.name}`, () => light(c), hill(f.x, f.z) + 1.4)
  }
  for (const g of s.gear) {
    if (isPotGear(g) || Math.hypot(g.x - x, g.z - z) > 4) continue
    const mine = isMine(g)
    const y = hill(g.x, g.z)
    if (g.kind === 'lantern') { if (mine) offer(g.x, g.z, 1.2, `gear${g.id}`, 'Move or pick up your lantern', () => startMove(g.kind, g.id), y + 0.95) }
    else if (isBucket(g.kind)) offer(g.x, g.z, 1.2, `gear${g.id}:${g.fish?.length}`, mine ? 'Look into your bucket' : `Look into ${g.name}'s bucket`, () => openBucket(g.id), y + 1.15)
    // From behind, your own chair is there to be moved, and from the front to be sat on
    else if (mine && (x - g.x) * Math.sin(g.ry) + (z - g.z) * Math.cos(g.ry) < -0.15) offer(g.x, g.z, 1.5, `gear${g.id}move`, 'Move or fold up your chair', () => startMove(g.kind, g.id), y + 1.35)
    else if (!sitterOn(g)) offer(g.x, g.z, 1.5, `gear${g.id}`, mine ? 'Sit on your camping chair' : `Sit on ${g.name}'s camping chair`, () => sitChair(g), y + 1.35)
  }
  GROWS.forEach((g, i) => {
    if (Math.abs(g.z - z) > 3 || s.cut.includes(i) || s.stock[g.kind] >= materialCarry(s.owned, g.kind)) return
    offer(g.x, g.z, g.kind === 'vine' ? 1.6 : 2.7, `grow${i}`, CUT[g.kind], () => send({ t: 'cut', i }), Math.max(hill(g.x, g.z), hill(x, z)) + 1.3)
  })
  if (s.stock.sticks < carryOf(s.owned)) STICKS.forEach((t, i) => {
    if (Math.abs(t.z - z) < 2 && !s.bare.includes(i)) offer(t.x, t.z, 1.7, `twig${i}`, t.n > 1 ? 'Pick up branches' : 'Pick up twigs', () => send({ t: 'twig', i }), hill(t.x, t.z) + 0.9)
  })
}

/** The nearest burning camp fire or lantern, for the lamp: how bright it is, how high it hangs, and whether it flickers. Null further away, where the light would not reach. */
export function campLight(): { id: number; x: number; y: number; z: number; k: number; fire: boolean } | null {
  if (me.pos.z < TLANG.z0) return null
  let best: ReturnType<typeof campLight> = null
  let d = 30
  const now = serverNow()
  for (const c of get().camps) {
    if (!burning(c, now)) continue
    const f = fireOf(c)
    const k = Math.hypot(f.x - me.pos.x, f.z - me.pos.z)
    if (k < d) { d = k; best = { id: c.id, ...f, y: hill(f.x, f.z) + 1.7, k: 50 * sizeOf(c, now), fire: true } }
  }
  // Beside a fire a lantern adds nothing
  if (d < 7) return best
  if (get().hold === 'lantern') return { id: 0, x: me.pos.x + Math.sin(me.ry) * 0.7, y: me.pos.y + 1.5, z: me.pos.z + Math.cos(me.ry) * 0.7, k: 15, fire: false }
  for (const g of get().gear) {
    const k = g.kind === 'lantern' ? Math.hypot(g.x - me.pos.x, g.z - me.pos.z) : Infinity
    if (k < d) { d = k; best = { id: g.id, x: g.x, y: hill(g.x, g.z) + 0.95, z: g.z, k: 13, fire: false } }
  }
  return best
}
/** Bigger with more wood on it, and small before it goes out. */
const sizeOf = (c: Camp, now: number) => { const left = (c.ends - now) / 60_000; return left <= 0 ? 0 : 0.35 + 0.4 * smoothstep(left, 0, 2) + 0.25 * smoothstep(left, 2, 30) }

// ---- Shapes, each made once ----

const kept = new Map<string, THREE.BufferGeometry>()
const once = (key: string, make: (kit: Kit) => void) => {
  let g = kept.get(key)
  if (!g) { const kit = new Kit(); make(kit); kept.set(key, (g = kit.done())) }
  return g
}
const TINTS = [['#e0692e', '#f3a45c'], ['#2f7f86', '#7cc0bd'], ['#d9a62e', '#f4d37c'], ['#a8443c', '#dd8a72'], ['#5a7d3a', '#a3c072'], ['#5566a8', '#9fb0e0']]
/** A ridge tent: two slopes of canvas, its flaps at the front tied back, or closed, mats and a lantern inside. The biggest has upright walls. */
const tentShape = (tint: number, size: Sleepers, shut: boolean) => once(`tent${tint}:${size}${shut}`, (kit) => {
  const [a, b] = TINTS[tint]
  const { w, h, l, wall, beds } = TENTS[size]
  /** How high the canvas is that far from the middle. */
  const roof = (x: number) => h - ((h - wall) * Math.abs(x)) / w
  const tri = (p: V3, q: V3, r: V3, c: string) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q, ...r], 3))
    g.computeVertexNormals()
    kit.add(g, new THREE.Matrix4(), c)
  }
  const quad = (p: V3, q: V3, r: V3, s: V3, c: string) => { tri(p, q, r, c); tri(p, r, s, c) }
  for (const k of [-1, 1]) {
    // The slopes sag a little, and reach out over the door
    const [top, mid, low] = [[-l, l + 0.22].map((z): V3 => [0, h, z]), [-l, l + 0.22].map((z): V3 => [k * w * 0.47, roof(w * 0.47) - 0.03, z]), [-l, l + 0.05].map((z): V3 => [k * w, wall, z])]
    const face = (p: V3, q: V3, r: V3, s: V3, c: string) => (k > 0 ? quad(p, q, r, s, c) : quad(p, s, r, q, c))
    face(top[0], top[1], mid[1], mid[0], a)
    face(mid[0], mid[1], low[1], low[0], a)
    kit.bar([k * w, 0.05, -l], [k * w, 0.05, l], 0.07, b)
    if (size === 4) {
      // Upright walls with a window, and the front closed but for the door
      const door = 0.85
      face([k * w, wall, -l], [k * w, wall, l], [k * w, 0.04, l], [k * w, 0.04, -l], b)
      kit.box([0.03, 0.34, 0.8], [k * w, 0.34, 0], '#3a3f47')
      kit.bar([k * w, wall, -l], [k * w, wall, l + 0.05], 0.05, a)
      face([k * door, roof(door), l], [k * w, wall, l], [k * w, 0.04, l], [k * door, 0.04, l], a)
      kit.bar([k * door, 0.04, l], [k * door, roof(door), l], 0.05, b)
      if (shut) face([0, h - 0.03, l + 0.02], [k * door, roof(door) - 0.02, l + 0.02], [k * door, 0.05, l + 0.02], [0, 0.05, l + 0.05], b)
      else face([k * 0.1, roof(0.1) - 0.04, l + 0.01], [k * door, roof(door) - 0.02, l + 0.01], [k * door, 0.05, l + 0.02], [k * (door - 0.2), h * 0.42, l + 0.08], b)
      if (!shut) kit.bar([k * (door - 0.22), h * 0.42, l + 0.1], [k * (door + 0.03), h * 0.42, l + 0.03], 0.05, '#f6ead0')
    } else if (shut) {
      face([0, h - 0.04, l + 0.04], [k * w * 0.5, roof(w * 0.5) - 0.03, l + 0.02], [k * w * 0.98, 0.05, l], [0, 0.05, l + 0.06], b)
    } else {
      // The flap, tied back to its side
      face([0, h - 0.04, l], [k * 0.34, h * 0.4, l + 0.1], [k * w * 0.98, 0.05, l], [k * w * 0.5, h * 0.5, l - 0.02], b)
      kit.bar([k * 0.42, h * 0.38, l + 0.06], [k * 0.62, h * 0.4, l], 0.05, '#f6ead0')
    }
    // Ropes and pegs
    const [rx, ry] = size === 4 ? [w, wall] : [w * 0.5, h * 0.5]
    for (const z of [-l, l]) { kit.bar([k * rx, ry, z], [k * (w + 0.55), 0, z * 1.18], 0.016, '#f2ead8'); kit.bar([k * (w + 0.55), -0.1, z * 1.18], [k * (w + 0.62), 0.16, z * 1.2], 0.04, '#8d95a0') }
    // The back
    if (k > 0) quad([0, h, -l], [w, wall, -l], [w, 0.04, -l], [0, 0.04, -l], a)
    else quad([0, h, -l], [0, 0.04, -l], [-w, 0.04, -l], [-w, wall, -l], a)
  }
  kit.bar([0, h, -l], [0, h, l + 0.22], 0.06, b)
  // The zip, with little ties across it
  if (shut) { kit.bar([0, 0.05, l + 0.07], [0, h - 0.06, l + 0.05], 0.035, '#f6ead0'); for (const y of [0.25, 0.5, 0.72]) kit.bar([-0.11, h * y, l + 0.08], [0.11, h * y, l + 0.08], 0.03, '#f6ead0') }
  // No pole in the door, for whoever crawls in
  kit.bar([0, 0, -l + 0.03], [0, h, -l + 0.03], 0.05, '#8a6a4a')
  // Its floor, a mat with a pillow for everybody, and a lantern that hangs from the ridge
  kit.box([w * 2, 0.09, l * 2], [0, 0, 0], '#4a4036')
  beds.forEach((x, i) => {
    kit.box([size === 1 ? 0.7 : 0.78, 0.07, l * 2 - 0.3], [x, 0.07, 0], ['#3f6d9a', '#9a4a3f', '#4d7d4a', '#8a6a3a'][i])
    kit.box([0.5, 0.1, 0.32], [x, 0.13, -l + 0.36], '#f4f2ec')
  })
  kit.box([0.14, 0.2, 0.14], [0, h - 0.34, l - 0.12], '#ffdf9a', 1)
  kit.box([0.17, 0.04, 0.17], [0, h - 0.22, l - 0.12], '#3a3f47')
})
/** A sleeping bag on a mat, flat or with somebody in it up to the chest. */
const BAGS = [['#3f6d9a', '#f3a45c'], ['#a8443c', '#f4d37c'], ['#4d7d4a', '#f4efe0'], ['#6a4f9a', '#7cc0bd']]
const bagShape = (tint: number, l: number, full: boolean) => once(`bag${tint}:${l}${full}`, (kit) => {
  const [a, b] = BAGS[tint]
  const [z0, z1] = [l - 0.16, l - 1.52]
  const [mid, long] = [(z0 + z1) / 2, z0 - z1]
  kit.box([0.76, 0.08, l * 2 - 0.34], [0, 0.13, 0], b)
  const [y, tall] = full ? [0.24, 0.74] : [0.2, 0.2]
  kit.put('ball', [0.76, tall, long * 1.12], [0, y, mid], a)
  kit.put('ball', [0.72, tall, 0.62], [0, y, z0 - 0.24], a)
  // The seams of its quilting, the turned down edge and the zip
  for (let k = 0; k < 4; k++) kit.put('ball', [0.74 - Math.abs(k - 1.5) * 0.04, tall * 1.01, 0.05], [0, y, z0 - 0.3 - k * 0.25], b)
  kit.put('ball', [0.7, full ? 0.6 : 0.24, 0.16], [0, y - 0.02, z1 + 0.14], '#f4efe0')
  kit.box([0.54, 0.1, 0.34], [0, 0.2, -l + 0.36], b)
})
const FLAGS = ['#e5533b', '#f4d37c', '#2fb58a', '#5b8def', '#f2f5f7', '#ff8a5c']
/** Everything that decorates a tent, in one shape. */
const decoShape = (size: Sleepers, deco: readonly TentDeco[]) => once(`deco${size}:${[...deco].sort().join()}`, (kit) => {
  const { w, l, h, wall } = TENTS[size]
  const front = l + 0.24
  const roof = (x: number) => h - ((h - wall) * Math.abs(x)) / w
  const has = (d: TentDeco) => deco.includes(d)
  if (has('fairyLights')) for (const k of [-1, 1]) {
    // Down both edges of the door, and along the sides
    for (let i = 0; i <= 7; i++) {
      const x = (i / 7) * w * 0.98
      kit.put('dot', [0.075, 0.075, 0.075], [k * x, roof(x) - 0.02 - (i % 2) * 0.05, front], ['#ffdf9a', '#ff9f6b', '#9fdcff'][i % 3], 1)
      if (i) kit.bar([k * ((i - 1) / 7) * w * 0.98, roof(((i - 1) / 7) * w * 0.98) - 0.02 - ((i - 1) % 2) * 0.05, front], [k * x, roof(x) - 0.02 - (i % 2) * 0.05, front], 0.014, '#2f5a3a')
    }
    for (let i = 0; i <= 8; i++) {
      const x = w * 0.5
      kit.put('dot', [0.07, 0.07, 0.07], [k * (x + 0.03), roof(x) + 0.03 - (i % 2) * 0.05, -l + (i / 8) * l * 2], ['#ffdf9a', '#ff9f6b', '#9fdcff'][i % 3], 1)
    }
  }
  if (has('bunting')) {
    // From the ridge out to a peg on either side
    const [tx, ty] = [w + 0.5, size === 4 ? 0.75 : 0.35]
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) {
      const at = (u: number): V3 => [k * tx * u, h + 0.04 - (h - ty) * u - Math.sin(u * Math.PI) * 0.1, front + 0.1]
      const [p, q] = [at(i / 6), at((i + 1) / 6)]
      kit.bar(p, q, 0.018, '#f2ead8')
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.2, p[2] + 0.01], 3))
      g.computeVertexNormals()
      kit.add(g, new THREE.Matrix4(), FLAGS[(i + (k > 0 ? 0 : 3)) % FLAGS.length])
    }
    for (const k of [-1, 1]) kit.bar([k * tx, -0.05, front + 0.1], [k * tx, ty + 0.06, front + 0.1], 0.035, '#8a6a4a')
  }
  if (has('tentStar')) {
    const y = h + 0.42
    kit.bar([0, h - 0.05, l], [0, y, l], 0.03, '#8a6a4a')
    for (let k = 0; k < 5; k++) { const a = k * 1.2566; kit.put('cone', [0.19, 0.27, 0.1], [Math.sin(a) * 0.14, y + 0.08 + Math.cos(a) * 0.14, l], '#ffd166', 1, { rz: -a }) }
    kit.put('ball', [0.22, 0.22, 0.13], [0, y + 0.08, l], '#ffedb8', 1)
  }
  if (has('puanThrow')) for (const k of [-1, 1]) {
    // Red with black and white bands and a fringe, over the ridge
    const to = w * (size === 4 ? 0.62 : 0.66)
    const lie = (u: number, z: number, up: number): V3 => [k * to * u + k * up * 0.5, roof(to * u) + up, z]
    const strip = (z0: number, z1: number, up: number, c: string) => { for (let i = 0; i < 4; i++) {
      const [p, q, r, s] = [lie(i / 4, z0, up), lie(i / 4, z1, up), lie((i + 1) / 4, z1, up), lie((i + 1) / 4, z0, up)]
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(k > 0 ? [...p, ...q, ...r, ...p, ...r, ...s] : [...p, ...r, ...q, ...p, ...s, ...r], 3))
      g.computeVertexNormals()
      kit.add(g, new THREE.Matrix4(), c)
    } }
    strip(-0.75, 0.55, 0.035, '#a8202e')
    for (const z of [-0.72, -0.16, 0.4]) strip(z, z + 0.12, 0.045, '#1d1a20')
    for (const z of [-0.68, -0.12, 0.44]) strip(z, z + 0.035, 0.052, '#f4efe0')
    for (let i = 0; i <= 12; i++) { const p = lie(1, -0.73 + i * 0.105, 0.03); kit.bar(p, [p[0] + k * 0.03, p[1] - 0.11, p[2]], 0.016, '#f4efe0') }
  }
  if (has('doorRug')) {
    const z = l + 0.52
    ;[['#b5533c', 1.1, 0.68], ['#f4d37c', 0.86, 0.5], ['#2f7f86', 0.6, 0.32], ['#f4efe0', 0.3, 0.15]].forEach(([c, x, y], i) => kit.put('cyl', [x as number, 0.03, y as number], [0, 0.035 + i * 0.008, z], c as string))
  }
  if (has('flowerPots')) for (const k of [-1, 1]) {
    const [x, z] = [k * (w * 0.8 + 0.1), l + 0.36]
    kit.put('cyl', [0.24, 0.2, 0.24], [x, 0.1, z], '#c8693a')
    kit.put('cyl', [0.28, 0.05, 0.28], [x, 0.21, z], '#b35a2f')
    kit.put('ball', [0.3, 0.18, 0.3], [x, 0.29, z], '#3f8a2e')
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + k; kit.put('dot', [0.11, 0.09, 0.11], [x + Math.cos(a) * 0.11, 0.36 + (i % 3) * 0.045, z + Math.sin(a) * 0.11], ['#ff6b9d', '#ffd166', '#f2f5f7'][i % 3]) }
  }
})
/** The bags in a tent, each filled out while somebody lies on its mat. */
function Bags({ c }: { c: Camp }) {
  const { beds, l } = TENTS[c.size]
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const at = useRef(0)
  useFrame(({ clock }) => {
    if (Math.abs(clock.elapsedTime - at.current) < 0.3) return
    at.current = clock.elapsedTime
    refs.current.forEach((m, i) => { if (m) m.geometry = bagShape(i, l, onMat(c, i)) })
  })
  return <>{beds.slice(0, c.bags).map((x, i) => <mesh key={i} ref={(m) => { refs.current[i] = m }} position-x={x} geometry={bagShape(i, l, false)} material={bakedMat} />)}</>
}
/** Firewood in rows between two pegs. */
const pileShape = (n: number) => once(`pile${n}`, (kit) => {
  // The rows get shorter towards the top
  let left = n
  for (let row = 0, y = 0.07; left > 0; row++, y += 0.105) {
    const wide = Math.max(1, 9 - row)
    for (let i = 0; i < Math.min(left, wide); i++) {
      const k = row * 20 + i
      const l = 0.95 + dice(k, 420) * 0.3
      const z = (i - (wide - 1) / 2) * 0.125
      const c = ['#7a5636', '#6b4a30', '#8a6440', '#5f412a'][Math.floor(dice(k, 421) * 4)]
      kit.put('cyl', [0.12, l, 0.12], [(dice(k, 422) - 0.5) * 0.14, y, z], c, 0, { rz: Math.PI / 2, ry: (dice(k, 423) - 0.5) * 0.12 })
      kit.put('cyl', [0.09, l + 0.012, 0.09], [(dice(k, 422) - 0.5) * 0.14, y, z], '#d8b286', 0, { rz: Math.PI / 2, ry: (dice(k, 423) - 0.5) * 0.12 })
    }
    left -= wide
  }
})
/** Stones, logs and the two forked sticks for the spit. */
const hearth = (on: boolean) => once(`hearth${on}`, (kit) => {
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; kit.put('lump', [0.27, 0.2, 0.23], [Math.cos(a) * 0.56, 0.06, Math.sin(a) * 0.56], k % 3 ? '#6b6f78' : '#80848c', 0, { ry: a }) }
  kit.put('cyl', [0.98, 0.04, 0.98], [0, 0.02, 0], on ? '#2a2624' : '#4b4744')
  if (on) kit.put('cyl', [0.66, 0.03, 0.66], [0, 0.05, 0], '#ff4a10', 1)
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; kit.bar([Math.cos(a) * 0.38, 0.05, Math.sin(a) * 0.38], [Math.cos(a + 0.4) * -0.06, on ? 0.5 : 0.24, Math.sin(a + 0.4) * -0.06], 0.085, on ? '#4a2f1c' : '#25211f', 0, true) }
  for (const k of [-1, 1]) {
    kit.bar([k * 0.86, 0, 0], [k * 0.8, 0.98, 0], 0.05, '#6b4a30', 0, true)
    for (const q of [-1, 1]) kit.bar([k * 0.8, 0.96, 0], [k * 0.8, 1.13, q * 0.09], 0.036, '#6b4a30', 0, true)
  }
})
/** The kettle on two flat stones at the edge of the fire. */
const kettleShape = () => once('kettle', (kit) => {
  const [c, dark, metal] = ['#2f7f86', '#2f3a46', '#9aa6b2']
  for (const k of [-1, 1]) kit.put('lump', [0.2, 0.2, 0.3], [k * 0.1, 0.08, 0], '#5b5f68', 0, { ry: k })
  kit.put('cyl', [0.3, 0.16, 0.3], [0, 0.26, 0], c)
  kit.put('ball', [0.3, 0.17, 0.3], [0, 0.34, 0], c)
  kit.put('dot', [0.06, 0.06, 0.06], [0, 0.44, 0], dark)
  kit.bar([0.12, 0.27, 0], [0.26, 0.4, 0], 0.045, c, 0, true)
  for (const k of [-1, 1]) kit.bar([k * 0.13, 0.34, 0], [k * 0.1, 0.53, 0], 0.016, metal, 0, true)
  kit.bar([-0.1, 0.53, 0], [0.1, 0.53, 0], 0.035, dark, 0, true)
})
/** How the skin changes over the fire: from raw through golden to black. */
const SKIN = ['#f0b9a4', '#eab183', '#dd9a55', '#c9822e', '#b96f22', '#6d3d1c', '#2b211d']
/** A whole chicken on its spit, legs tied together. */
const bird = (step: number) => once(`bird${step}`, (kit) => {
  const c = SKIN[step]
  kit.put('cyl', [0.03, 1.86, 0.03], [0, 0, 0], '#9aa0a8', 0, { rz: Math.PI / 2 })
  kit.put('ball', [0.44, 0.31, 0.33], [0, 0, 0], c)
  kit.put('ball', [0.26, 0.24, 0.28], [-0.13, 0.03, 0], c)
  for (const k of [-1, 1]) {
    kit.put('ball', [0.24, 0.15, 0.14], [0.15, -0.03, k * 0.12], c, 0, { ry: k * 0.35 })
    kit.bar([0.22, -0.02, k * 0.09], [0.37, 0.01, k * 0.035], 0.05, c, 0, true)
    kit.put('dot', [0.06, 0.06, 0.06], [0.39, 0.01, k * 0.035], step < 6 ? '#f4efe0' : '#4a403a')
    kit.put('ball', [0.17, 0.07, 0.1], [-0.12, 0.02, k * 0.17], c, 0, { ry: -k * 0.5 })
  }
})
const spit = () => once('spit', (kit) => kit.put('cyl', [0.03, 1.86, 0.03], [0, 0, 0], '#9aa0a8', 0, { rz: Math.PI / 2 }))
/** How much of a fish's own colors the fire has taken by each step of SKIN. */
const BROWNED = [0, 0.25, 0.45, 0.65, 0.75, 0.9, 0.97]
const fishes = new Map<string, THREE.BufferGeometry>()
/** A fish on the spit, browner with each step. */
function spitFish(id: FishId, step: number) {
  const key = `${id}${step}`
  let g = fishes.get(key)
  if (g) return g
  g = fishShape(id).clone()
  const c = g.attributes.color as THREE.BufferAttribute
  const [own, skin] = [new THREE.Color(), new THREE.Color(SKIN[step])]
  for (let i = 0; i < c.count; i++) { own.fromBufferAttribute(c, i).lerp(skin, BROWNED[step]); c.setXYZ(i, own.r, own.g, own.b) }
  fishes.set(key, g)
  return g
}
const birdStep = (ms: number) => (ms < CAMP.cookMs ? Math.min(3, Math.floor((ms / CAMP.cookMs) * 3)) : Math.min(6, 3 + Math.floor(((ms - CAMP.cookMs) / CAMP.burntMs) * 3)))
/** Twigs with a fork or two, lying flat. */
const twigShape = () => once('twig', (kit) => {
  const [a, b, c] = ['#7d5a3b', '#94704c', '#664629']
  kit.bar([-0.55, 0.05, 0.02], [0.05, 0.09, -0.05], 0.06, a)
  kit.bar([0.05, 0.09, -0.05], [0.58, 0.05, 0.08], 0.045, a)
  kit.bar([0, 0.09, -0.04], [0.32, 0.15, -0.3], 0.035, c)
  kit.bar([-0.4, 0.06, 0.24], [0.42, 0.07, 0.2], 0.045, b)
  kit.bar([-0.2, 0.07, 0.22], [-0.42, 0.14, 0.42], 0.03, b)
  kit.bar([-0.35, 0.05, -0.22], [0.2, 0.12, 0.12], 0.04, c)
})

/** The flames of all sizes in one shape: x, z, height, width and color of each. */
const FLAMES: [number, number, number, number, string][] = [[0, 0, 1.15, 0.36, '#ff5a14'], [0.13, 0.08, 0.82, 0.25, '#ff8a22'], [-0.13, -0.07, 0.74, 0.24, '#ff8a22'], [0.02, -0.12, 0.62, 0.2, '#ffa83a'], [0, 0.03, 0.5, 0.17, '#ffe27a']]
const flameShape = (() => {
  const pos: number[] = []
  const col: number[] = []
  const phase: number[] = []
  const c = new THREE.Color()
  FLAMES.forEach(([x, z, h, r, hex], k) => {
    const cone = new THREE.ConeGeometry(r, h, 7, 3, true).toNonIndexed()
    const p = cone.attributes.position
    c.set(hex)
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + h / 2, p.getZ(i) + z)
      col.push(c.r, c.g, c.b)
      phase.push(k * 1.7)
    }
    cone.dispose()
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.2)
  return g
})()
const time = { value: 0 }
const flameMat = new THREE.ShaderMaterial({
  uniforms: { t: time }, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  vertexShader: `uniform float t; attribute float phase; varying vec3 vC; varying float vY;
    void main() {
      vC = color; vY = position.y; vec3 p = position;
      float u = t + phase + modelMatrix[3].x;
      p.y *= 1. + .14 * sin(u * (7. + phase)) + .08 * sin(u * 13.);
      p.x += p.y * p.y * (.1 * sin(u * 5. + p.y * 4.) + .07); p.z += p.y * p.y * .09 * cos(u * 4.3 + p.y * 5.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: 'varying vec3 vC; varying float vY; void main() { gl_FragColor = vec4(vC, .92 - .35 * vY);\n#include <colorspace_fragment>\n}',
})
const SPARKS = 9
const sparkShape = (() => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3))
  g.setAttribute('i', new THREE.Float32BufferAttribute(Array.from({ length: SPARKS }, (_, i) => i), 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2)
  return g
})()
const sparkMat = new THREE.ShaderMaterial({
  uniforms: { t: time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `uniform float t; attribute float i; varying float k;
    void main() {
      float u = fract(t * .5 + i / ${SPARKS}.); k = 1. - u;
      vec4 p = modelViewMatrix * vec4(sin(i * 2.4 + t) * .4 * u + .3 * u * u, .4 + u * 2.6, cos(i * 1.9 + t * .8) * .4 * u, 1.);
      gl_Position = projectionMatrix * p; gl_PointSize = clamp(38. * k / -p.z, 1., 7.);
    }`,
  fragmentShader: 'varying float k; void main() { gl_FragColor = vec4(1., .72, .32, k * step(length(gl_PointCoord - .5), .5)); }',
})
/** Soft puffs from the spout while the tea is hot. */
const steamMat = new THREE.ShaderMaterial({
  uniforms: { t: time }, transparent: true, depthWrite: false,
  vertexShader: `uniform float t; attribute float i; varying float k;
    void main() {
      float u = fract(t * .28 + i / ${SPARKS}.); k = u;
      vec4 p = modelViewMatrix * vec4(.27 + sin(i * 2.4 + t) * .05 * u + .12 * u, .42 + u * .75, cos(i * 1.9 + t) * .06 * u, 1.);
      gl_Position = projectionMatrix * p; gl_PointSize = clamp((60. + 160. * u) / -p.z, 1., 60.);
    }`,
  fragmentShader: 'varying float k; void main() { gl_FragColor = vec4(vec3(.93), .3 * (1. - k) * smoothstep(0., .12, k) * smoothstep(.5, .1, length(gl_PointCoord - .5))); }',
})
const poolMat = new THREE.MeshBasicMaterial({ map: glowDot, color: '#ff8a3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
const lampPool = poolMat.clone()
lampPool.color.set('#ff9a45')
const poolShape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

/** Lies as the ground does at that place. */
function useLie(x: number, z: number, ry: number) {
  return useMemo(() => {
    const e = 0.9
    const up = new THREE.Vector3(hill(x - e, z) - hill(x + e, z), 2 * e, hill(x, z - e) - hill(x, z + e)).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry))
    return { position: new THREE.Vector3(x, hill(x, z), z), quaternion: q }
  }, [x, z, ry])
}
const FAR = 75
function OneCamp({ c }: { c: Camp }) {
  const root = useRef<THREE.Group>(null!)
  const canvas = useRef<THREE.Mesh>(null!)
  const fire = useRef<THREE.Group>(null)
  const stones = useRef<THREE.Mesh>(null)
  const pool = useRef<THREE.Mesh>(null)
  const roast = useRef<THREE.Group>(null)
  const meat = useRef<THREE.Mesh>(null)
  const steam = useRef<THREE.Points>(null)
  const name = useRef<THREE.Group>(null!)
  const f = fireOf(c)
  const p = pileOf(c)
  const tent = useLie(c.x, c.z, c.ry)
  const hearthAt = useLie(f.x, f.z, c.ry)
  const pileAt = useLie(p.x, p.z, c.ry + Math.PI / 2)
  useLook((eye) => {
    const d = Math.hypot(eye.x - c.x, eye.z - c.z)
    show(root.current, d < reach(FAR))
    show(name.current, d < 16)
  })
  const high = c.shelter ? shelterTop(c.shelter) : TENTS[c.size].h
  useFrame(() => {
    if (!root.current.visible) return
    const now = serverNow()
    if (c.shelter) canvas.current.geometry = shelterShape(c.shelter, now)
    const k = sizeOf(c, now)
    if (fire.current) { fire.current.visible = k > 0; fire.current.scale.set(0.6 + 0.4 * k, 0.45 + 0.65 * k, 0.6 + 0.4 * k) }
    if (stones.current) stones.current.geometry = hearth(k > 0)
    if (pool.current) { pool.current.visible = k > 0 && sky.dark > 0.05; const s = (2.6 + 2 * k) * (1 + 0.03 * Math.sin(time.value * 9)); pool.current.scale.set(s, 1, s) }
    if (steam.current) steam.current.visible = k > 0 && teaReady(c, now)
    if (roast.current && c.chicken) {
      const step = birdStep(roasted(c, now))
      if (meat.current) meat.current.geometry = c.chicken.fish ? spitFish(c.chicken.fish.fish, step) : bird(step)
      if (k > 0) roast.current.rotation.x = time.value * 0.9
    }
  })
  return (
    <group ref={root}>
      <group {...tent}>
        <mesh ref={canvas} geometry={c.shelter ? shelterShape(c.shelter, serverNow()) : tentShape(c.id % TINTS.length, c.size, c.shut)} material={bakedMat} castShadow receiveShadow />
        {c.deco.length > 0 && <mesh geometry={decoShape(c.size, c.deco)} material={bakedMat} castShadow />}
        {c.bags > 0 && <Bags c={c} />}
      </group>
      <group position={[c.x, hill(c.x, c.z) + TENTS[c.size].h + 0.25, c.z]}><Zzz on={() => dozing(c)} size={1.5} /></group>
      <group ref={name} position={[c.x, hill(c.x, c.z) + high - 0.4, c.z]}><Label text={`${isMine(c) ? 'Your' : `${c.name}'s`} ${wordFor(c)}`} y={0.95} /></group>
      {c.wood > 0 && <mesh {...pileAt} geometry={pileShape(c.wood)} material={bakedMat} castShadow />}
      {c.ends > 0 && <group {...hearthAt}>
        <mesh ref={stones} geometry={hearth(false)} material={bakedMat} castShadow />
        <group ref={fire} position-y={0.08} visible={false}>
          <mesh geometry={flameShape} material={flameMat} renderOrder={2} />
          <points geometry={sparkShape} material={sparkMat} renderOrder={3} />
        </group>
        <mesh ref={pool} geometry={poolShape} material={poolMat} position-y={0.12} visible={false} renderOrder={1} />
        {c.kettle && <group position={[0.08, 0, 0.56]}><mesh geometry={kettleShape()} material={bakedMat} castShadow /><points ref={steam} geometry={sparkShape} material={steamMat} renderOrder={3} visible={false} /></group>}
        {c.chicken && <group ref={roast} position-y={1.06}>
          {c.chicken.fish ? <>
            <mesh geometry={spit()} material={bakedMat} castShadow />
            <mesh ref={meat} geometry={spitFish(c.chicken.fish.fish, 0)} material={fishMat} rotation-y={Math.PI / 2} scale={Math.min(1.25, 0.55 + 0.25 * Math.cbrt(c.chicken.fish.kg))} castShadow />
          </> : <mesh ref={meat} geometry={bird(0)} material={bakedMat} castShadow />}
        </group>}
      </group>}
    </group>
  )
}

/** A folding chair of canvas between crossed metal legs, facing +z. */
const chairShape = () => once('chair', (kit) => {
  const [cloth, dark, metal] = ['#2f6f86', '#235567', '#c9d2da']
  kit.box([0.56, 0.04, 0.48], [0, 0.4, 0], cloth)
  kit.box([0.56, 0.5, 0.04], [0, 0.72, -0.27], cloth, 0, { rx: -0.16 })
  kit.box([0.4, 0.05, 0.045], [0, 0.93, -0.302], '#f3a45c', 0, { rx: -0.16 })
  kit.box([0.5, 0.06, 0.03], [0, 0.375, 0.235], dark)
  for (const k of [-1, 1]) {
    const x = k * 0.29
    kit.bar([x, 0, 0.27], [x, 0.41, -0.25], 0.03, metal, 0, true)
    kit.bar([x, 0, -0.27], [x, 0.41, 0.25], 0.03, metal, 0, true)
    kit.bar([x, 0.36, -0.22], [x, 0.99, -0.33], 0.03, metal, 0, true)
    kit.bar([x, 0.36, 0.24], [x, 0.63, 0.24], 0.026, metal, 0, true)
    kit.box([0.07, 0.035, 0.52], [x, 0.645, -0.01], '#f3a45c')
    kit.bar([k * 0.27, 0.03, 0.26 * k], [-k * 0.27, 0.38, 0.26 * k], 0.022, metal, 0, true)
  }
})
/** A camping lantern with a red cap and a wire handle. */
const lanternShape = () => once('lantern', (kit) => {
  const [red, dark] = ['#c8442e', '#2f3a46']
  kit.put('cyl', [0.27, 0.07, 0.27], [0, 0.035, 0], dark)
  kit.put('cyl', [0.24, 0.05, 0.24], [0, 0.09, 0], red)
  kit.put('cyl', [0.19, 0.2, 0.19], [0, 0.21, 0], '#ffdf9a', 1)
  kit.put('cyl', [0.25, 0.05, 0.25], [0, 0.33, 0], red)
  kit.put('cone', [0.22, 0.1, 0.22], [0, 0.4, 0], red)
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; kit.bar([Math.cos(a) * 0.105, 0.09, Math.sin(a) * 0.105], [Math.cos(a) * 0.105, 0.33, Math.sin(a) * 0.105], 0.016, dark) }
  for (const k of [-1, 1]) { kit.bar([k * 0.12, 0.33, 0], [k * 0.09, 0.5, 0], 0.014, '#9aa6b2'); kit.bar([k * 0.09, 0.5, 0], [0, 0.56, 0], 0.014, '#9aa6b2') }
})
/** How high the water stands in each fish bucket, and how far out its fish go. */
const BUCKET_WATER = { bucket: 0.31, bigBucket: 0.37 }
const BUCKET_OUT = { bucket: 0.12, bigBucket: 0.25 }
/** A blue fish bucket with white rims and a handle folded down, full of water. */
const bucketShape = () => once('bucket', (kit) => {
  const [blue, rim, metal] = ['#3f82b8', '#e8edf2', '#c9d2da']
  kit.put('cyl', [0.38, 0.3, 0.38], [0, 0.15, 0], blue)
  kit.put('cyl', [0.395, 0.03, 0.395], [0, 0.015, 0], rim)
  kit.put('cyl', [0.41, 0.035, 0.41], [0, 0.29, 0], rim)
  kit.put('cyl', [0.35, 0.02, 0.35], [0, BUCKET_WATER.bucket - 0.01, 0], '#2f7488')
  const arc = Array.from({ length: 7 }, (_, i) => (i / 6) * Math.PI)
  for (let i = 0; i < 6; i++) kit.bar([Math.cos(arc[i]) * 0.21, 0.28 - Math.sin(arc[i]) * 0.1, Math.sin(arc[i]) * 0.2], [Math.cos(arc[i + 1]) * 0.21, 0.28 - Math.sin(arc[i + 1]) * 0.1, Math.sin(arc[i + 1]) * 0.2], 0.016, metal)
})
/** The big one: a wide green tub with a grip on either side. */
const bigBucketShape = () => once('bigBucket', (kit) => {
  const [green, rim, metal] = ['#3a8f6a', '#e8edf2', '#c9d2da']
  kit.put('cyl', [0.66, 0.35, 0.66], [0, 0.175, 0], green)
  kit.put('cyl', [0.68, 0.035, 0.68], [0, 0.018, 0], rim)
  kit.put('cyl', [0.675, 0.03, 0.675], [0, 0.2, 0], rim)
  kit.put('cyl', [0.7, 0.045, 0.7], [0, 0.345, 0], rim)
  kit.put('cyl', [0.62, 0.02, 0.62], [0, BUCKET_WATER.bigBucket - 0.005, 0], '#2f7488')
  for (const q of [-1, 1]) {
    for (const z of [-0.09, 0.09]) kit.bar([q * 0.33, 0.27, z], [q * 0.41, 0.27, z], 0.022, metal)
    kit.bar([q * 0.41, 0.27, -0.1], [q * 0.41, 0.27, 0.1], 0.026, metal)
  }
})
/** What stands over a fish bucket: whose it is, and how many fish are in it. */
function BucketName({ g }: { g: Gear }) {
  const root = useRef<THREE.Group>(null!)
  useLook((eye) => show(root.current, Math.hypot(eye.x - g.x, eye.z - g.z) < 13))
  const n = g.fish?.length ?? 0
  return <group ref={root} position={[g.x, hill(g.x, g.z), g.z]}><Label text={`${isMine(g) ? 'Your' : `${g.name}'s`} bucket: ${n} fish`} y={g.kind === 'bucket' ? 0.8 : 0.88} /></group>
}
/** A round pot of dark clay full of rice beer, with a cord round its neck and a bamboo pipe to drink through. The big one is half as high again as a chair's seat. */
const potShape = (item: PotItem) => once(item, (kit) => {
  const k = item === 'zupui5' ? 0.8 : 1
  const [clay, dark, band] = ['#8f4d2e', '#5f2f1d', '#dca468']
  // Its outline from the foot up: how far out, and how high
  const line: [number, number][] = [[0, 0], [0.15, 0], [0.2, 0.05], [0.29, 0.19], [0.31, 0.3], [0.27, 0.42], [0.17, 0.52], [0.16, 0.58], [0.21, 0.63], [0.18, 0.64], [0.14, 0.58]]
  const turned = (pts: [number, number][], c: string) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * k, y * k)), 16); kit.add(g, new THREE.Matrix4(), c); g.dispose() }
  turned(line, clay)
  for (const [r, y] of [[0.3, 0.24], [0.314, 0.3], [0.302, 0.35]]) turned([[r, y - 0.012], [r + 0.008, y], [r - 0.004, y + 0.012]], band)
  turned([[0.172, 0.525], [0.182, 0.545], [0.166, 0.565]], '#c9b07a')
  kit.put('cyl', [0.31 * k, 0.02, 0.31 * k], [0, 0.585 * k, 0], '#efe6c8')
  // Husks that float on top
  for (let i = 0; i < 7; i++) { const a = i * 2.4; const r = (0.03 + (i % 3) * 0.04) * k; kit.put('box', [0.03, 0.008, 0.014], [Math.cos(a) * r, 0.6 * k, Math.sin(a) * r], '#c9a45a', 0, { ry: a }) }
  // The pipe, bent over the rim, and two little ears
  kit.bar([-0.05 * k, 0.4 * k, 0], [0.12 * k, 0.86 * k, 0], 0.028, '#d9b45a', 0, true)
  kit.bar([0.12 * k, 0.86 * k, 0], [0.3 * k, 0.8 * k, 0], 0.024, '#d9b45a', 0, true)
  for (const q of [-1, 1]) kit.put('ball', [0.08 * k, 0.05 * k, 0.05 * k], [0, 0.43 * k, q * 0.27 * k], dark)
})
/** What stands over a pot: whose it is, and how much is left. */
function PotName({ g }: { g: Pot }) {
  const root = useRef<THREE.Group>(null!)
  useLook((eye) => show(root.current, Math.hypot(eye.x - g.x, eye.z - g.z) < 7))
  return <group ref={root} position={[g.x, hill(g.x, g.z), g.z]}><Label text={`${isMine(g) ? 'Your' : `${g.name}'s`} Zupui: ${g.cups ? `${g.cups}/${POTS[g.kind].cups}` : 'empty'}`} y={g.kind === 'zupui5' ? 0.76 : 0.98} /></group>
}
const GEAR_MAX = 60
/** Fish that show in all buckets near you. */
const FISH_MAX = 900
const many = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, most = GEAR_MAX) => { const x = new THREE.InstancedMesh(g, m, most); x.frustumCulled = false; x.count = 0; x.renderOrder = order; return x }
const tint = new THREE.Color()
/** The chairs, lanterns, pots, buckets and the fish in them near you, one draw each, and the light on the ground round every lantern, also the ones that are carried. */
function Stood() {
  const gear = useStore((s) => s.gear)
  const all = useMemo(() => {
    const chairs = many(chairShape(), bakedMat)
    chairs.castShadow = true
    return { campChair: chairs, lantern: many(lanternShape(), bakedMat), bucket: many(bucketShape(), bakedMat), bigBucket: many(bigBucketShape(), bakedMat), zupui5: many(potShape('zupui5'), bakedMat), zupui10: many(potShape('zupui10'), bakedMat), fish: many(fishShape('plain'), fishMat, 0, FISH_MAX), pools: many(poolShape, lampPool, 1) }
  }, [])
  useEffect(() => () => Object.values(all).forEach((m) => m.dispose()), [all])
  const seen = useRef('')
  const o = useMemo(() => new THREE.Object3D(), [])
  useLook((eye) => {
    const near = eye.z < TLANG.z0 - 20 && !farSight() ? [] : gear.filter((g) => Math.hypot(g.x - eye.x, g.z - eye.z) < reach(60))
    // With so much in view the nearest come first
    if (near.length > GEAR_MAX) near.sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z))
    const key = near.map((g) => `${g.id}:${g.x}:${g.z}:${g.ry}:${g.fish?.map((f) => f.id)}`).join()
    if (key === seen.current) return
    seen.current = key
    for (const kind of GEAR_KINDS) {
      const mesh = all[kind]
      const list = near.filter((g) => g.kind === kind).slice(0, GEAR_MAX)
      list.forEach((g, n) => {
        o.position.set(g.x, hill(g.x, g.z) - 0.02, g.z)
        o.rotation.set(0, g.ry, 0)
        o.scale.setScalar(1)
        o.updateMatrix()
        mesh.setMatrixAt(n, o.matrix)
      })
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
      show(mesh, list.length > 0)
    }
    // They crowd at the top with their heads out, big ones more than small ones
    let n = 0
    for (const g of near) if (isBucket(g.kind)) for (const [i, f] of (g.fish ?? []).entries()) {
      if (n >= FISH_MAX) break
      const kind = FISH[f.fish]
      const [a, out] = [i * 2.4 + g.id, i ? 0.06 + (BUCKET_OUT[g.kind] - 0.06) * Math.sqrt((i * 0.37) % 1) : 0.03]
      const long = [0.27, 0.32, 0.38, 0.42][kind.rare]
      o.position.set(g.x + Math.sin(a) * out, hill(g.x, g.z) - 0.02 + BUCKET_WATER[g.kind] + long * 0.12, g.z + Math.cos(a) * out)
      o.rotation.set(-1.05 - 0.25 * ((i * 0.61) % 1), a, 0, 'YXZ')
      o.scale.set(long * 1.15, long * 1.15, long)
      o.updateMatrix()
      all.fish.setMatrixAt(n, o.matrix)
      all.fish.setColorAt(n++, tint.set(kind.c).multiplyScalar(1.5))
    }
    o.rotation.order = 'XYZ'
    all.fish.count = n
    all.fish.instanceMatrix.needsUpdate = true
    if (all.fish.instanceColor) all.fish.instanceColor.needsUpdate = true
    show(all.fish, n > 0)
  })
  useFrame(({ camera }) => {
    let n = 0
    const pool = (x: number, y: number, z: number) => {
      if (n >= GEAR_MAX || Math.hypot(x - camera.position.x, z - camera.position.z) > reach(60)) return
      o.position.set(x, y + 0.1, z)
      o.rotation.set(0, 0, 0)
      o.scale.set(3.4, 1, 3.4)
      o.updateMatrix()
      all.pools.setMatrixAt(n++, o.matrix)
    }
    if (sky.dark > 0.05 && camera.position.z > TLANG.z0 - 20) {
      for (const g of gear) if (g.kind === 'lantern') pool(g.x, hill(g.x, g.z), g.z)
      const { players, hold } = get()
      if (hold === 'lantern') pool(me.pos.x, hill(me.pos.x, me.pos.z), me.pos.z)
      for (const e of ents.values()) if (players[e.id]?.hold === 'lantern' && e.pos.z > TLANG.z0) pool(e.pos.x, hill(e.pos.x, e.pos.z), e.pos.z)
    }
    all.pools.visible = n > 0
    all.pools.count = n
    if (n) all.pools.instanceMatrix.needsUpdate = true
  })
  return <>{Object.entries(all).map(([k, m]) => <primitive key={k} object={m} />)}{gear.map((g) => isBucket(g.kind) ? <BucketName key={g.id} g={g} /> : isPotGear(g) && <PotName key={g.id} g={g} />)}</>
}

/** The twigs and branches near you, all in one draw. */
function Twigs() {
  const bare = useStore((s) => s.bare)
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(twigShape(), bakedMat, STICKS.length)
    m.frustumCulled = false
    m.count = 0
    return m
  }, [])
  useEffect(() => () => mesh.dispose(), [mesh])
  const seen = useRef('')
  useLook((eye) => {
    const near = eye.z < TLANG.z0 - 20 && !farSight() ? [] : STICKS.flatMap((s, i) => (!bare.includes(i) && Math.hypot(s.x - eye.x, s.z - eye.z) < reach(42) ? [i] : []))
    show(mesh, near.length > 0)
    if (near.join() === seen.current) return
    seen.current = near.join()
    const o = new THREE.Object3D()
    near.forEach((i, n) => {
      const s = STICKS[i]
      o.position.set(s.x, hill(s.x, s.z) + 0.03, s.z)
      o.rotation.y = s.ry
      o.scale.setScalar(s.n > 1 ? 1.3 : 0.85)
      o.updateMatrix()
      mesh.setMatrixAt(n, o.matrix)
    })
    mesh.count = near.length
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

const ghostMats = ['#e5533b', '#5ff0b0'].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42, depthWrite: false, fog: false }))
const GEAR_SHAPES: Record<GearKind, () => THREE.BufferGeometry> = { campChair: chairShape, lantern: lanternShape, bucket: bucketShape, bigBucket: bigBucketShape, zupui5: () => potShape('zupui5'), zupui10: () => potShape('zupui10') }
/** What you are putting somewhere else, where it would stand now: green where there is room, red where not. */
function Ghost() {
  const root = useRef<THREE.Group>(null!)
  const what = useRef<THREE.Mesh>(null!)
  const fire = useRef<THREE.Mesh>(null!)
  useFrame(() => {
    const it = movingIt()
    const at = it && moveSpot()
    root.current.visible = !!at
    if (!it || !at) return
    const tent = 'size' in it
    what.current.geometry = tent ? tentShape(it.id % TINTS.length, it.size, it.shut) : GEAR_SHAPES[it.kind]()
    what.current.position.set(at.x, hill(at.x, at.z), at.z)
    what.current.rotation.y = at.ry
    fire.current.visible = tent
    if (tent) { const f = fireOf({ size: it.size, ...at }); fire.current.position.set(f.x, hill(f.x, f.z), f.z) }
    what.current.material = fire.current.material = ghostMats[+at.ok]
  })
  return <group ref={root} visible={false}><mesh ref={what} geometry={lanternShape()} renderOrder={4} frustumCulled={false} /><mesh ref={fire} geometry={hearth(false)} renderOrder={4} frustumCulled={false} /></group>
}

export function Camps() {
  const camps = useStore((s) => s.camps)
  useFrame(({ clock }) => {
    time.value = clock.elapsedTime % 3600
    poolMat.opacity = 0.26 * sky.dark
    lampPool.opacity = 0.2 * sky.dark
  })
  return <><Twigs /><Growing /><Stood /><Ghost />{camps.map((c) => <OneCamp key={c.id} c={c} />)}</>
}
