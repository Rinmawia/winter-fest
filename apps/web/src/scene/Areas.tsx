import { type RenderCallback, useFrame } from '@react-three/fiber'
import { RN, RN_LANES, RN_LAP, RN_RISE, RN_ROAD, hill, inArena, lapsTo } from '@winter-fest/shared'
import { type ReactNode, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { farSight } from '../lib/farSight.ts'
import { GFX } from '../lib/gfx.ts'
import { DEEP_FOG, deepColor, inDeep, river, wild } from '../lib/wild.ts'
import { sky } from '../lib/sky.ts'
import { get } from '../lib/store.ts'

/**
 * Leaves out the area nobody can see from where the camera is. Ramhlun North lies behind a row of tall
 * houses, so from the street the fest only shows through the two lanes, and from the fest only the backs
 * of those houses show. `look` runs before every picture, so the stage cam and photos get their own answer.
 */
export const area = {
  /** Whether your own view has the fest in it, and what is further off there, see Fest. */
  fest: true, off: true,
}
/** `street` runs from 0 at the fest to 1 on the street. */
type Looker = (eye: THREE.Vector3, street: number) => void
const lookers = new Set<Looker>()
export function useLook(fn: Looker) {
  const now = useRef(fn)
  now.current = fn
  useEffect(() => {
    const l: Looker = (e, s) => now.current(e, s)
    lookers.add(l)
    return () => void lookers.delete(l)
  }, [])
}

/** On the street the night closes in sooner. That hides where the next lap of the street is put, see Ramhlun.tsx. */
const STREET_FOG = [24, 90] as const
/** From Sakawrhmuituai Tlang the slopes go far down before they are lost in the air. */
const HILL_FOG = [60, 480] as const
/** In the drone with Realistic on, see lib/farSight.ts. The haze starts as near as usual, so the air is still there, but nothing is lost in it so soon. */
const FAR_FOG = [55, 650] as const
/** Beyond this nothing of the street has to be there. */
export const STREET_END = STREET_FOG[1] + 1
/** Up in the air, as with the drone, both areas are in view again. */
const HIGH = [9, 15] as const
const { smoothstep, lerp } = THREE.MathUtils

export function look(scene: THREE.Scene, eye: THREE.Vector3) {
  const street = inArena(eye.z) ? 0 : (1 - smoothstep(eye.z, -27, -17)) * (1 - smoothstep(eye.y - hill(eye.x), ...HIGH))
  const wide = farSight()
  const [near, far] = wide ? FAR_FOG : GFX[get().quality].fog
  const [hillNear, hillFar] = wide ? FAR_FOG : HILL_FOG
  const fog = scene.fog as THREE.Fog | null
  if (fog) {
    // Mist and rain close in too, but you can always see who is around you
    const thick = Math.max(sky.mist, sky.rain * 0.35)
    const k = wild(eye)
    const deep = inDeep(eye)
    river.wet.value = deep ? 1 : 0
    for (const c of [scene.background as THREE.Color, fog.color]) if (deep) deepColor(c); else c.setRGB(...sky.color.fog.toArray(), THREE.SRGBColorSpace)
    fog.near = lerp(lerp(lerp(near, hillNear, k), STREET_FOG[0], street), 4, thick)
    fog.far = lerp(lerp(lerp(far, hillFar, k), STREET_FOG[1], street), 72, thick)
    if (deep) [fog.near, fog.far] = DEEP_FOG
  }
  lookers.forEach((l) => l(eye, street))
}

/** Nobody in the arena sees the street over its walls, only a drone high above does. */
export const streetHidden = (eye: THREE.Vector3) => inArena(eye.z) && !(farSight() && eye.y > HIGH[1])

const still = () => {}
/** Hides something with everything in it. Unlike `visible` alone, its matrices are not worked out either. */
export function show(o: THREE.Object3D, on: boolean) {
  o.visible = on
  if (on) delete (o as { updateMatrixWorld?: unknown }).updateMatrixWorld
  else o.updateMatrixWorld = still
}
/** Moves something by whole laps of the street. */
export const lapped = (o: THREE.Object3D, laps: number) => o.position.set(laps * RN_LAP, -laps * RN_RISE, 0)

/** The ways out of the street, seen from it: the gap's middle and half its width, and how far aside you can look through it for each metre you stand back. */
const GAPS = [{ x: (RN_LANES[0].x0 + RN_LANES[0].x1) / 2, half: 4.5, aside: 1.15 }, { x: 52.2, half: 5.8, aside: 1.5 }]
/** The front of the houses on the fest's side. */
const FRONT = RN_ROAD.z + RN_ROAD.half + RN_ROAD.walk
const festFrom = (eye: THREE.Vector3, street: number) =>
  street < 1 || GAPS.some((g) => Math.abs(eye.x - g.x - lapsTo(g.x, eye.x) * RN_LAP) < g.half + g.aside * Math.max(0, FRONT - eye.z) + 3)

/** Everything on the fest's side. `off` is for what no lane looks out on: the park and the carnival, and the plaza, which is too far. */
export function Fest({ off = false, children }: { off?: boolean; children: ReactNode }) {
  const root = useRef<THREE.Group>(null!)
  useLook((eye, street) => {
    show(root.current, off ? !(street > 0 && eye.z < FRONT && eye.y - hill(eye.x) < HIGH[0]) : festFrom(eye, street))
    // Seen from past the west end, the yard at the east end is one lap further
    lapped(root.current, street > 0 && eye.z < RN.z1 ? lapsTo((RN.x1 - 116) / 2, eye.x) : 0)
  })
  return <group ref={root} name={off ? 'off' : 'fest'}>{children}</group>
}

/** useFrame for things at the fest that only have to move while they can be seen. */
export function useFestFrame(fn: RenderCallback, off = false) {
  useFrame((s, dt, f) => { if (off ? area.off : area.fest) fn(s, dt, f) })
}
/** Settles what your own view has in it, for the rest of the frame. */
export function lookOwn(scene: THREE.Scene, eye: THREE.Vector3) {
  look(scene, eye)
  const street = !inArena(eye.z) && eye.z < FRONT && eye.y - hill(eye.x) < HIGH[0] ? 1 : 0
  area.fest = festFrom(eye, street)
  area.off = !street
}
