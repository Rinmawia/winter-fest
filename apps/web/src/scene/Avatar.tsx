import { useFrame } from '@react-three/fiber'
import { Flower } from './Flowers.tsx'
import { kiteModel } from './Kites.tsx'
import { WORKOUT, poseOf, isFloaty, KITE, kiteSeedOf, RUAI_PLATE, RUAI_TABLE, PRO_CAMERA, WORK_ITEM, COLORS, Anim, DANCES, KIT, POSES, type AvatarLook, type ItemId, PhoneBit, RIDES, bulkOf, headScale, isBlaster, isMelee, FOODS, type FoodKind, isFlower, isFood, worn } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { inEyes, own as own_, ownFigure } from '../lib/firstPerson.ts'
import { type Pose, cam, me, selfieHold, serverNow } from '../lib/runtime.ts'
import { floorPose } from './floorDance.ts'
import { otbPose } from './otbDance.ts'
import { starNow } from '../lib/stars.ts'
import { useStore } from '../lib/store.ts'
import { type P3, shade, shape, skull } from './clay.ts'
import { OPEN, SHUT, SPIRAL_GEO, eyeSpot, faceOf, spiralMat_ } from './face.ts'
import { RuaiPlate } from './ruaiPlate.tsx'
import { Bake, Ball, Box, Cone, Cyl, Live, makeCanvas } from './prims.tsx'
import { ProjectorBody, SpeakerBody } from './SpeakerBody.tsx'
import { HELMET, JOINT, LIMBS, dressed } from './wardrobe.ts'
import { useJointed } from './jointed.tsx'
import { BODY, MOUTH, RAISE, kissBend, sizeOf } from './body.ts'

/** Extra animation codes that only the band uses. Past 63, the last one a position can carry, so they never clash with a player's. */
export const Band = { guitar: 64, drums: 65, sing: 66, keys: 67 } as const

/** See Cull.tsx: no arms or heads go missing on their own. */
const WHOLE = { whole: 1.2 }
/** A ball round everything the limbs and what they wear can reach, whatever the dance. */
const ROOM = { middle: [0, 1.1, 0] as [number, number, number], reach: 2.6 }
const DANCE_SET = new Set(DANCES)
const POSE_SET = new Set(POSES.map((x) => x.code))
/**
 * Selfie poses use the free left hand; the right one stays on the phone: [armL.x, armL.z, head.x, head.yaw, head.tilt].
 * The arm is aimed at a spot worked out from the shoulder, so the hand lands beside the head or in front of it, never inside it.
 */
const POSED: Record<number, readonly [number, number, number, number, number]> = {
  [Anim.heart]: [-2.95, 0.5, -0.04, -0.1, 0.16],
  [Anim.fingerHeart]: [-2.28, -0.06, 0.02, -0.08, 0.08],
  [Anim.kpeace]: [-2.35, 0.1, 0.02, -0.08, 0.16],
  [Anim.hairTouch]: [-2.62, 0.3, -0.04, 0.1, -0.2],
}
/** The selfie pose they strike right now, or 0 while the hand is needed for something else. */
export function striking(pose: Pose) {
  const code = poseOf(pose.phone)
  const a = pose.anim
  if (!code || pose.cradle || pose.hug || pose.kissTo || a === Anim.kiss || a === Anim.hug || WORKOUT.has(a) || ((a === Anim.swim || a === Anim.paddle) && pose.strokes)) return 0
  return code
}

/** Where the selfie lens is, from the feet, is wherever CameraRig puts it: see selfieHold. */
const GRIP = { side: 0.1, down: 0.2, back: 0.06 }
/** How high a bench is, see sitBench. */
const SEAT_H = 0.42
const lens = new THREE.Vector3()
const grip = new THREE.Vector3()
const axis = new THREE.Vector3()
const spin = new THREE.Quaternion()
const bent = new THREE.Euler()

/** Toy-like figure, about 1.8 m tall, feet at the origin, facing +z. */
export function Avatar({ look: own, pose, hold, phone = 0, kit = 0, plate = 0, beam = true, mole = false, tag = '', pace = 1, helmet = hold === WORK_ITEM }: { /** How quickly they move, for people who only stroll. */ pace?: number; /** The rider's yellow helmet, on whenever the work scooter is out. */ helmet?: boolean; mole?: boolean; look: AvatarLook; pose: Pose; hold: ItemId | null; phone?: number; kit?: number; /** What is on their Krismas Ruai plate. */ plate?: number; beam?: boolean; /** Whose kite it is, as in PlayerInfo.tag. */ tag?: string }) {
  const look = worn(own)
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const armL = useRef<THREE.Group>(null!)
  const armR = useRef<THREE.Group>(null!)
  const legL = useRef<THREE.Group>(null!)
  const legR = useRef<THREE.Group>(null!)
  const hand = useRef<THREE.Group>(null!)
  const mag = useRef<THREE.Group>(null!)
  const trailMat = useRef<THREE.MeshBasicMaterial>(null)
  const item = useRef<THREE.Group>(null)
  const dish = useRef<THREE.Group>(null)
  const pipe = useRef<THREE.Group>(null)
  const vest = useRef<THREE.Group>(null!)
  /** What they dive with, see lib/dive.ts. */
  const mask = useRef<THREE.Group>(null)
  const tube = useRef<THREE.Group>(null)
  const tank = useRef<THREE.Group>(null)
  const fins = useRef<(THREE.Group | null)[]>([])
  const horn = useRef<THREE.Group>(null)
  const mobile = useRef<THREE.Group>(null)
  const wheels = useRef<THREE.Group>(null)
  const peace = useRef<THREE.Group>(null!)
  const fheart = useRef<THREE.Group>(null!)
  /** The pointing finger of either hand. */
  const finger = useRef<(THREE.Mesh | null)[]>([])
  const bar = useRef<THREE.Group>(null!)
  const strap = useRef<THREE.Group>(null)
  const skates = useRef<(THREE.Group | null)[]>([])
  const face = useRef<THREE.Mesh>(null!)
  const dizzy = useRef<THREE.Group>(null!)
  /** Zozial: when this drag began (local ms), and the exhaled puffs. */
  const smokeAt = useRef(-1e9)
  const smokeOn = useRef(false)
  const puffs = useRef<THREE.Group>(null!)
  const puffMat = useMemo(puffMats, [])
  const q = useStore((s) => s.quality)
  const seed = useRef(Math.random() * 10)
  const lean = useRef(0)
  /** Bowing at the waist: the upper body turns around the hips. */
  const waist = useRef<THREE.Group>(null!)
  /** The waist now: the bow, and for a kiss while sitting the turn, and the lean towards the other one. */
  const bend = useRef({ bow: 0, turn: 0, lean: 0, side: 0 })
  const { geo, hold: keep } = useMemo(() => dressed(look, helmet), [look, q, helmet])
  useEffect(() => keep(), [keep])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime * pace + seed.current
    const a = pose.anim
    const s = Math.sin
    // [armL.x, armR.x, armL.z, armR.z, legL.x, legR.x, body.y, body.yaw, head.x, head.yaw, head.tilt, leg spread]
    // ..., body lean forward
    let p = [s(t * 1.6) * 0.04, -s(t * 1.6) * 0.04, 0.06, -0.06, 0, 0, 0, 0, s(t * 0.9) * 0.04, 0, 0, 0, 0]
    if (a === Anim.walk) {
      const w = s(t * 10)
      p = [w * 0.75, -w * 0.75, 0.05, -0.05, -w * 0.75, w * 0.75, Math.abs(Math.cos(t * 10)) * 0.045, 0, 0, 0, 0, 0, 0.04]
    } else if (a === Anim.run) {
      const w = s(t * 14)
      p = [w * 1.1 - 0.35, -w * 1.1 - 0.35, 0.1, -0.1, -w * 1.05, w * 1.05, Math.abs(Math.cos(t * 14)) * 0.09, 0, 0.12, 0, 0, 0, 0.2]
    }
    // A Phung lumbers: each heavy step lands with the ground it covers (see Magic.tsx), knees high, arms hanging, head low
    if (look.legend === 'phung' && (a === Anim.walk || a === Anim.run)) {
      const w = s((pose.stride ?? t * 2.4) * Math.PI)
      const big = a === Anim.run ? 1.25 : 1
      p = [w * 0.5 * big - 0.15, -w * 0.5 * big - 0.15, 0.3, -0.3, -w * 0.72 * big, w * 0.72 * big, Math.abs(w) * 0.1 * big - 0.03, w * 0.14, 0.16, -w * 0.12, w * 0.09, 0.05, 0.17 * big]
    } else if (a === Anim.jump) p = [-2.5, -2.5, 0.35, -0.35, -0.75, -0.15, 0, 0, -0.12, 0, 0, 0.06, 0]
    else if (a === Anim.pullup && pose.climbs) {
      // On a rock: one hand and the other foot reach up while the others push down
      const w = s((pose.climbed ?? 0) * 5.2)
      const still = s(t * 1.5) * 0.03
      p = [-2.55 - w * 0.45, -2.55 + w * 0.45, 0.3, -0.3, -0.6 + w * 0.5, -0.6 - w * 0.5, 0.04 + still, w * 0.09, -0.2, 0, w * 0.05, 0.14, 0.06]
    } else if (a === Anim.pullup) {
      const up = (s(t * 2.6) + 1) / 2
      p = [-2.95, -2.95, 0.22, -0.22, -0.25, 0.1, 0.05 + up * 0.38, 0, -0.1 - up * 0.1, 0, 0, 0, 0]
    } else if (a === Anim.lift) {
      const up = Math.max(0, s(t * 2.2))
      p = [-1.2 - up * 1.75, -1.2 - up * 1.75, 0.32 - up * 0.1, -0.32 + up * 0.1, 0, 0, -0.04 + up * 0.03, 0, -0.08, 0, 0, 0.12, 0]
    } else if (a === Anim.pushup) {
      const up = (s(t * 3) + 1) / 2
      p = [-1.5, -1.5, 0.28, -0.28, 0, 0, 0.12 + up * 0.14, 0, -1.1, 0, 0, 0, 1.38 - up * 0.08]
    } else if (a === Anim.seat || a === Anim.swing) {
      p = a === Anim.swing ? [-2.75, -2.75, 0.12, -0.12, -1.45, -1.45, -0.62, 0, 0.05, 0, 0, 0.05, 0] : [-0.55, -0.55, 0.12, -0.12, -1.45, -1.45, -0.62, 0, s(t * 0.7) * 0.06, s(t * 0.4) * 0.3, 0, 0.08, 0]
    } else if (a === Anim.slide) p = [-2.6, -2.6, 0.5, -0.5, -1.5, -1.5, -0.6, 0, 0.1, 0, 0, 0.1, -0.35]
    else if (a === Anim.wave) p = [0, -2.8, 0.08, -0.35 + s(t * 9) * 0.35, 0, 0, 0, 0, 0]
    else if (a === Anim.cheer) p = [-2.8 + s(t * 11) * 0.25, -2.8 - s(t * 11) * 0.25, 0.25, -0.25, 0, 0, Math.abs(s(t * 7)) * 0.22, 0, -0.2]
    else if (a === Anim.dance) {
      const b = s(t * 7)
      p = [-1.2 + b * 0.7, -1.2 - b * 0.7, 0.3, -0.3, b * 0.3, -b * 0.3, Math.abs(b) * 0.1, s(t * 3.5) * 0.5, b * 0.12]
    } else if (a === Anim.shuffle) {
      // Heel-toe steps out to the side, arms pumping low
      const b = s(t * 9)
      p = [-0.5 + b * 0.5, -0.5 - b * 0.5, 0.25, -0.25, b * 0.45, -b * 0.45, Math.abs(s(t * 9)) * 0.06, s(t * 4.5) * 0.25, 0.06, 0, 0, 0.12 + Math.abs(b) * 0.14, 0.05]
    } else if (a === Anim.robot) {
      // Stiff, in steps: each part snaps to a new angle four times a second
      const k = Math.floor(t * 4)
      const q = (n: number) => ((k * n) % 3) - 1
      p = [-1.5 + q(1) * 0.5, -1.5 + q(2) * 0.5, 0.15, -0.15, 0, 0, 0, q(5) * 0.35, 0, q(7) * 0.3, 0, 0.05, 0]
    } else if (a === Anim.disco) {
      // Point up across the body, point down, repeat
      const up = s(t * 4.5) > 0
      p = [-0.3, up ? -2.9 : -0.2, 0.15, up ? -0.55 : 0.55, 0.1, -0.1, Math.abs(s(t * 9)) * 0.08, up ? 0.35 : -0.35, up ? -0.2 : 0.15, up ? 0.3 : -0.2, 0, 0.1, 0]
    } else if (a === Anim.bounce) {
      // Knees, a nod, and hands in the air
      const b = Math.abs(s(t * 6))
      p = [-2.6 + b * 0.3, -2.6 + b * 0.3, 0.5, -0.5, -b * 0.25, -b * 0.25, b * 0.16 - 0.04, 0, -0.1 + b * 0.18, 0, 0, 0.1, b * 0.08]
    } else if (a === Anim.salsa) {
      // Quick quick slow, with the hips and one hand up
      const b = s(t * 7)
      p = [-1.2 + b * 0.2, -1.9, 0.5, -0.2 + s(t * 3.5) * 0.25, b * 0.4, -b * 0.4, Math.abs(b) * 0.05, s(t * 3.5) * 0.45, 0.05, -s(t * 3.5) * 0.2, s(t * 3.5) * 0.08, 0.06, 0]
    } else if (a === Anim.twirl) {
      // One arm up and a full turn on the spot
      p = [-0.6, -3.0, 0.6, -0.1, 0.1, -0.1, 0.04, t * 7, -0.05, 0, 0, 0.04, 0]
    } else if (a === Anim.dip) {
      // Leaning far back, arms out
      p = [-1.6, -1.6, 0.9, -0.9, -0.5, 0.25, -0.15, 0, -0.35, 0, 0, 0.08, -0.6]
    } else if (a === Anim.duet) {
      // Slow sway with hands out to a partner, or to nobody
      const b = s(t * 2.6)
      p = [-1.25, -1.25, 0.22 + b * 0.05, -0.22 + b * 0.05, b * 0.12, -b * 0.12, Math.abs(b) * 0.03, b * 0.2, 0.08, b * 0.12, b * 0.06, 0.04, 0.02]
    } else if (a === Anim.sit) p = [-0.5, -0.5, 0.1, -0.1, -1.5, -1.5, -0.64, 0, 0]
    else if (a === Band.guitar) p = [-0.95, -0.75 + s(t * 14) * 0.25, -0.35, 0.45, 0.05, -0.05, Math.abs(s(t * 4)) * 0.04, s(t * 2) * 0.2, 0.15 + s(t * 8) * 0.12]
    else if (a === Band.drums) p = [-1.2 + s(t * 13) * 0.45, -1.2 - s(t * 13) * 0.45, -0.15, 0.15, -1.3, -1.3, -0.25, 0, s(t * 6.5) * 0.15]
    else if (a === Band.sing) p = [-0.4 + s(t * 2) * 0.6, -2.0, 0.4, 0.35, s(t * 3) * 0.1, -s(t * 3) * 0.1, Math.abs(s(t * 3)) * 0.04, s(t * 1.2) * 0.35, -0.1]
    else if (a === Band.keys) p = [-1.25 + s(t * 9) * 0.12, -1.25 + s(t * 7 + 1) * 0.12, -0.1, 0.1, 0, 0, 0, 0, 0.2 + s(t * 4) * 0.1]

    else if (a === Anim.otb) p = otbPose(pose.danceAt ? (serverNow() - pose.danceAt) / 1000 : t, p)
    else if (a === Anim.floss) {
      // Both arms swing across, one in front and one behind, hips the other way
      const side = s(t * 6)
      const fb = s(t * 12)
      p = [-0.5 * fb, 0.5 * fb, 0.3 + side * 0.55, -0.3 + side * 0.55, 0, 0, Math.abs(fb) * 0.03, -side * 0.3, 0, 0, side * 0.08, 0.06, 0]
    } else if (a === Anim.pony) {
      // Hands crossed on the reins, a gallop on the spot
      const b = s(t * 10)
      p = [-1.3 + b * 0.15, -1.3 + b * 0.15, -0.35, 0.35, s(t * 5) * 0.45, -s(t * 5) * 0.45, Math.abs(b) * 0.09, s(t * 2.5) * 0.25, 0.1 + b * 0.08, 0, 0, 0.14, 0.1]
    } else if (a === Anim.airGuitar) p = [-0.95, -0.75 + s(t * 15) * 0.32, -0.35, 0.45, 0.05, -0.05, Math.abs(s(t * 4)) * 0.05, s(t * 2) * 0.3, 0.25 + s(t * 8) * 0.22, 0, s(t * 4) * 0.1, 0.12, 0.15]
    else if (a === Anim.strum) p = [-0.95 + s(t * 1.3) * 0.05, -0.75 + s(t * 14) * 0.25, -0.35, 0.45, 0.05, -0.05, Math.abs(s(t * 4)) * 0.04, s(t * 2) * 0.2, 0.15 + s(t * 8) * 0.12, 0, s(t * 4) * 0.08]
    else if (a === Anim.hug) p = [-1.3, -1.3, -0.62, 0.62, 0, 0, 0, s(t * 2.4) * 0.25, 0.12, 0, s(t * 2.4) * 0.12, 0, 0.04]
    else if (a === Anim.offer) p = [0.05, -1.45, 0.08, 0.05, 0, 0, 0, 0, 0.14, 0, 0.06, 0, 0.12]
    // In the photobooth a pose is the whole move; in a selfie it goes on top of any other, see below
    else if (POSED[a]) { const [x, z, nod, yaw, tilt] = POSED[a]; p = [x, -1.72, z, -0.12, 0, 0, 0, 0, nod, yaw, tilt, 0, 0] }
    else if (a === Anim.kiss) {
      // Turned to the one whose hand you hold, leaning in, head tilted to one side so the two meet
      const turn = pose.link === 'handL' ? 1.15 : pose.link === 'handR' ? -1.15 : 0
      // The taller one bows (see waist below) and looks up a little from the bow; the shorter one lifts the chin
      const dip = pose.kissDip ?? 0
      const chin = dip < 0 ? Math.min(0.5, -dip * 3.2) : kissBend(dip, sizeOf(look.tall)) * 0.95
      p = [0.05, 0.05, 0.06, -0.06, 0, 0, 0, turn, 0.16 - chin, turn * 0.22, 0.2, 0, dip > 0 ? 0.02 : 0.12]
    }
    else if (a === Anim.lie || a === Anim.point) {
      const b = s(t * 1.3)
      // Hand in hand: flat, with the arms along the body. Alone: both hands under the head and the ankles crossed, watching the sky
      p = pose.link === 'handL' || pose.link === 'handR' ? [0.02, 0.02, 0.2, -0.2, 0, 0, b * 0.006, 0, b * 0.02, 0, 0, 0.05, 0]
        : [-3.35, -3.35, -0.34, 0.34, -0.02, -0.13, b * 0.006, 0, 0.12 + b * 0.02, s(t * 0.35) * 0.12, 0, -0.1, 0]
    }
    else if (a === Anim.sorry) {
      // On both knees, leaning in, hands pressed together and raised, pleading with a little bob
      const b = s(t * 5)
      p = [-1.8 + b * 0.14, -1.8 + b * 0.14, -0.4, 0.4, 1.45, 1.45, -0.6, 0, -0.2 + b * 0.05, 0, s(t * 1.3) * 0.12, 0.04, 0.3 + b * 0.05]
    }
    else if (a === Anim.fly) {
      // Stretched out on the wind: one fist ahead, the other arm along the body, legs trailing
      const b = s(t * 2.1)
      p = [0.3 + b * 0.05, -2.85 + b * 0.05, 0.2, -0.06, 0.1 + s(t * 5) * 0.07, 0.24 - s(t * 5) * 0.07, 0.3 + b * 0.05, 0, -0.85, 0, s(t * 1.3) * 0.05, 0.05, 1.12]
    } else if (a === Anim.float) {
      // Hanging in the air, arms open, robe and toes drifting
      const b = s(t * 1.7)
      p = [-0.12 + b * 0.05, -0.12 - b * 0.05, 0.72 + b * 0.08, -0.72 - b * 0.08, 0.16 + b * 0.05, 0.3 - b * 0.05, 0.34 + b * 0.09, s(t * 0.5) * 0.14, -0.1 + b * 0.04, 0, s(t * 0.8) * 0.05, 0.02, 0.03]
    } else if (a === Anim.conjure) {
      // Winding light between the palms, the feet just off the ground
      const c = Math.cos(t * 3.2)
      p = [-1.55 + s(t * 3.2) * 0.5, -1.55 - s(t * 3.2) * 0.5, -0.1 + c * 0.35, 0.1 + c * 0.35, 0.12, -0.1, 0.14 + s(t * 2) * 0.05, s(t * 1.6) * 0.35, -0.12, c * 0.15, 0, 0.05, 0.04]
    } else if (a === Anim.horn) p = [-1.75, -2.02 + s(t * 7) * 0.03, -0.62, 0.78, 0.1, -0.12, 0, 0.2, -0.3 + s(t * 7) * 0.02, 0, 0, 0.08, -0.1]
    else if (a === Anim.cast) p = [0.45, -1.62, 0.4, -0.02, 0.35, -0.3, -0.04, 0.3, -0.02, -0.25, 0, 0.06, 0.12]
    else if (a === Anim.bow) p = [-0.75, -0.75, -0.12, 0.12, 0, 0, 0, 0, 0.45 + s(t * 1.1) * 0.04, 0, 0, 0.03, 0]
    else if (a === Anim.cower) p = [-2.42, -2.42, -0.5, 0.5, 0.12, -0.16, -0.05, s(t * 41) * 0.07, 0.5, 0, s(t * 33) * 0.06, 0.02, 0.24 + s(t * 37) * 0.02]
    else if (a === Anim.roar) p = [-2.15 + s(t * 36) * 0.05, -2.15 - s(t * 36) * 0.05, 0.95, -0.95, 0.12, -0.14, 0.02, s(t * 40) * 0.05, -0.5, s(t * 2.4) * 0.3, s(t * 38) * 0.04, 0.16, -0.16]
    else if (a === Anim.call && look.legend === 'lal') {
      // The chief opens both arms, then draws the people in
      const b = s(t * 2.6)
      p = [-1.25 - b * 0.55, -1.25 - b * 0.55, 0.75 - b * 0.35, -0.75 + b * 0.35, 0, 0, 0, 0, -0.16 - b * 0.06, 0, 0, 0.03, -0.05]
    } else if (a === Anim.call) p = [-2.02, -2.02, -0.52, 0.52, 0.22, -0.22, 0.02, s(t * 1.8) * 0.3, -0.28, 0, 0, 0.09, -0.14 + s(t * 14) * 0.012]
    else if (a === Anim.lifted) {
      // Dangling: arms out for balance, feet looking for the floor
      const b = s(t * 3.4)
      p = [-0.6 + b * 0.35, -0.6 - b * 0.35, 1.05 + s(t * 2.1) * 0.15, -1.05 + s(t * 2.1) * 0.15, b * 0.42, -b * 0.42, 0, s(t * 0.9) * 0.4, 0.12, s(t * 1.7) * 0.3, s(t * 1.3) * 0.14, 0.09, s(t * 1.1) * 0.14]
    }
    else if (a === Anim.swim && pose.under) {
      // Flat in the water with the nose where they are going. With fins the legs do it all, without them the arms pull too
      const k = s(t * 2.9)
      const kick = s(t * (pose.dive === 'gear' ? 5 : 6.5)) * (pose.strokes ? 0.34 : 0.12)
      const sink = pose.sink ?? 0
      p = pose.strokes && pose.dive !== 'gear' ? [-1.9 + k * 1.1, -1.9 + k * 1.1, 0.6 + k * 0.5, -0.6 - k * 0.5, kick, -kick, 0.25, 0, -0.75, 0, 0, 0.08, 1.35 + sink]
        : pose.strokes ? [0.15, 0.15, 0.14, -0.14, kick, -kick, 0.25, s(t * 1.2) * 0.06, -0.8, 0, 0, 0.05, 1.4 + sink]
        : [-0.7 + k * 0.12, -0.7 - k * 0.12, 0.85 + k * 0.12, -0.85 + k * 0.12, 0.35 + kick, 0.35 - kick, 0.15, 0, -0.4, s(t * 0.5) * 0.25, 0, 0.1, 0.62]
    }
    else if (a === Anim.swim) {
      const k = s(t * 3.4)
      // Breaststroke, or upright and treading water. The jacket carries them either way
      p = pose.strokes ? [-2.2 + k * 0.7, -2.2 + k * 0.7, 0.75 + k * 0.6, -0.75 - k * 0.6, 0.2 + s(t * 7) * 0.22, 0.2 - s(t * 7) * 0.22, 0, 0, -0.95, 0, 0, 0.12, 1.12]
        : [-0.75 + k * 0.2, -0.75 - k * 0.2, 0.95 + k * 0.2, -0.95 + k * 0.2, s(t * 4) * 0.4, -s(t * 4) * 0.4, -0.62, 0, -0.08, s(t * 0.6) * 0.2, 0, 0.06, 0.1]
    } else if (a === Anim.paddle) {
      // In step with the paddles and the oars, which River.tsx draws
      const w = pose.strokes && !pose.angling ? s((serverNow() % 1e7) / 1000 * STROKE) : 0
      p = pose.aboard === 'boat' ? [-1.2 + w * 0.3, -1.2 + w * 0.3, 0.12, -0.12, -1.35, -1.35, -0.62, 0, 0.02, 0, 0, 0.1, 0.06 - w * 0.2]
        : [-1.12 - w * 0.4, -1.12 + w * 0.4, 0.06, -0.06, -1.45, -1.45, -0.62, w * 0.28, 0, -w * 0.2, 0, 0.08, 0.04]
    } else if (a === Anim.fish) p = [-0.95 + s(t * 0.8) * 0.02, -1.15 + s(t * 0.8) * 0.02, -0.5, 0.14, 0.05, -0.08, 0, 0.12, 0.06, -0.1 + s(t * 0.4) * 0.15, 0, 0.05, 0]
    else if (a === Anim.sleep || a === Anim.doze) p = [-0.5, -0.5, -0.5, 0.5, 0.03, -0.03, s(t * 1.4) * 0.008, 0, -0.08 + s(t * 1.4) * 0.02, 0.12, 0, 0, 0]
    else if (a >= Anim.cheraw && a <= Anim.dab) p = floorPose(a, t, p)
    // Scooting along: heels and hands push in turn
    if (pose.scoot && (a === Anim.sit || a === Anim.lie || a === Anim.point)) {
      const w = s(t * 8) * pose.scoot
      const far = a === Anim.sit ? 0.16 : 0.22
      p[4] += w * far; p[5] -= w * far
      p[6] += Math.abs(w) * 0.03
      p[7] += w * 0.08
      if (a === Anim.sit) { p[0] += (0.75 + w * 0.3) * pose.scoot; p[1] += (0.75 - w * 0.3) * pose.scoot }
    }
    // Long robes take short steps, or the legs would swing out through the cloth
    if ((look.legend === 'khuavang' || look.legend === 'lalruanga' || look.legend === 'lal') && (a === Anim.walk || a === Anim.run || a === Anim.lifted)) { p[4] *= 0.45; p[5] *= 0.45 }
    // Zozial: to the lips, a long drag, the hand drops, then the smoke comes out
    // The chief's bamboo pipe works the same way, again and again, whenever he stands still with empty hands
    const piping = look.legend === 'lal' && a === Anim.idle && !pose.hold && !(pose.phone & 3) && !pose.link && !pose.cradle && !pose.noSmoke
    // Drinking while lying or sitting on a floaty, only an arm and the head move
    const sipping = !!pose.aboard && !!pose.sipping && isFloaty(pose.aboard)
    const smoking = piping || ((a === Anim.sip || sipping) && pose.hold === 'zozial')
    if (smoking && (!smokeOn.current || (piping && performance.now() - smokeAt.current > PIPE_MS))) smokeAt.current = performance.now() + (piping && !smokeOn.current ? 900 : 0)
    smokeOn.current = smoking
    const su = (performance.now() - smokeAt.current) / 1000
    const raise = smoking ? step(0, 0.55, su) * (1 - step(1.55, 2.1, su)) : 0
    if (smoking) {
      const drag = step(0.5, 0.8, su) * (1 - step(1.4, 1.7, su))
      const out = step(1.9, 2.2, su) * (1 - step(3.1, 3.5, su))
      // The pipe is held out in front, so its stem meets the lips; a cigarette goes right up to them
      const [low, top, across] = piping ? [0.7, 1.9, 0.32] : [0.35, 2.3, 0.78]
      const was = p
      p = [s(t * 1.6) * 0.04, -low - (top - low) * raise, 0.06, 0.12 + across * raise, 0, 0, 0, 0, -0.06 * drag - 0.22 * out, 0.22 * out, 0.06 * out, 0, -0.05 * drag]
      if (sipping) p = was.map((x, i) => (i === 1 || i === 3 || i === 8 ? p[i] : x))
    }
    else if (sipping) { p[1] = -1.5 - 0.38 * Math.max(0, s(t * 3.2)); p[3] = 0.62; p[8] = 0.3 }
    // Hands over both sides, pulling the water along
    else if (pose.strokes && isFloaty(pose.aboard)) {
      const w = ((serverNow() % 1e7) / 1000) * STROKE
      p[0] = p[1] = (a === Anim.sit ? -0.15 : 0.3) + 0.3 * Math.cos(w)
      p[2] = 0.95 + 0.3 * s(w); p[3] = -p[2]
    }
    else if (a === Anim.sip) p = [0, -1.5 - 0.38 * Math.max(0, s(t * 3.2)), 0.06, 0.62, 0, 0, 0, 0, -0.12 - 0.15 * Math.max(0, s(t * 3.2))]
    else if (a === Anim.ride && (pose.hold === 'skateboard' || pose.hold === 'hoverboard')) p = [-0.25, -0.25, 0.75 + s(t * 2.3) * 0.12, -0.75 + s(t * 2.3) * 0.12, 0, 0, (pose.hold === 'hoverboard' ? 0.2 : 0.12) + s(t * 2.3) * 0.015, -1.25, 0.05, 1.05, 0, 0.16, 0]
    else if (a === Anim.ride && pose.hold === 'skates') {
      const w = s(t * 4.5)
      p = [w * 0.6 - 0.2, -w * 0.6 - 0.2, 0.25, -0.25, -w * 0.4, w * 0.4, 0.09, w * 0.12, 0.05, 0, 0, 0.1 + Math.abs(w) * 0.12, 0.18]
    } else if (a === Anim.ride && pose.hold === WORK_ITEM) {
      // Sitting on the scooter, feet on the board, hands on the bars
      p = [-1.16, -1.16, -0.05, 0.05, -1.32, -1.32, BIKE_SEAT, 0, 0.02, 0, 0, 0.05, 0.05]
    } else if (a === Anim.ride) p = [-0.68, -0.68, -0.1, 0.1, -0.08, 0.28 + s(t * 2) * 0.05, 0.12, 0, 0, 0, 0, 0, 0]

    const riding = a === Anim.ride
    const ph = pose.phone & 3
    const light = (pose.phone & PhoneBit.light) !== 0
    // The flash alone never pushes out what is in your hand: it only shows when the hand is empty or waving
    const inHand = ph !== PhoneBit.away || (light && (!pose.hold || a === Anim.wave))
    // The professional camera is what they take the picture with. The flash is still the phone's
    const pro = pose.hold === PRO_CAMERA && ph === PhoneBit.shoot && !light
    const free = a === Anim.idle || a === Anim.walk || a === Anim.run || a === Anim.sit || a === Anim.jump || a === Anim.seat
    const busy = WORKOUT.has(a) || a === Anim.swing || a === Anim.slide || a === Anim.swim || (a === Anim.paddle && !pose.angling)
    const strike = striking(pose)
    if (inHand && !busy) {
      // The phone takes the right hand, whatever else is going on
      if (ph === PhoneBit.selfie && (DANCE_SET.has(a) || a === Anim.twirl || a === Anim.dip)) {
        // Dancing in a selfie: keep the moves, only the phone hand stays up, and the body turns less
        p[1] = -1.72; p[3] = -0.12
        p[7] = Math.sin(p[7]) * 0.3
      } else if (ph === PhoneBit.selfie && (POSE_SET.has(a) || a === Anim.kiss)) {
        // Posing: the left hand and the head keep the pose
        p[1] = -1.72; p[3] = -0.12
      } else if (ph === PhoneBit.selfie) {
        p[0] = -2.45 + s(t * 2) * 0.06; p[1] = -1.72; p[2] = 0.35; p[3] = -0.12
        p[8] = -0.06; p[9] = -0.16; p[10] = 0.14
        // On a board you ride side on, but look into the lens
        if (riding) p[7] = 0
      } else if (ph === PhoneBit.shoot) { p[0] = p[1] = -1.62; p[2] = -0.42; p[3] = 0.42; p[8] = 0 }
      else if (ph === PhoneBit.look) { p[1] = -1.2; p[3] = 0.5; p[8] = 0.34 + s(t * 0.9) * 0.03; if (free || a === Anim.lie || a === Anim.point) { p[0] = -1.05; p[2] = -0.42 } }
      else if (a === Anim.wave) { p[1] = -2.85; p[3] = s(t * 2.6) * 0.5; p[10] = s(t * 2.6) * -0.08 }
      else if (light && free) { p[1] = -1.35; p[3] = -0.05 }
    } else if (pose.hold && !riding && !busy && (free || DANCE_SET.has(a))) {
      if (isBlaster(pose.hold)) {
        // Both hands on it, cheek to the sights, following the crosshair up and down
        p[0] = -1.42 - pose.aim; p[1] = -1.5 - pose.aim; p[2] = -0.68; p[3] = 0.2
        p[7] = DANCE_SET.has(a) ? p[7] : 0; p[8] = -pose.aim * 0.8 + 0.05; p[9] = -0.1; p[10] = -0.12
      }
      else if (pose.hold === 'skateboard' || pose.hold === 'hoverboard') { p[1] = p[1] * 0.3 - 0.12; p[3] = -0.3 }
      else if (pose.hold === 'skates') { p[1] = -0.3 + p[1] * 0.2; p[3] = -0.12 }
      else if (pose.hold === 'balloon') { p[1] = -2.2 + p[1] * 0.1; p[3] = -0.25 }
      else if (pose.hold === 'scooter' || pose.hold === WORK_ITEM) { p[1] = -0.42 + p[1] * 0.1; p[3] = -0.3 }
      else if (pose.hold === 'guitar' && free) { p[0] = -0.95; p[1] = -0.75; p[2] = -0.35; p[3] = 0.45 }
      else if (pose.table) {
        // At the table: down to the plate, up to the mouth, and a moment to chew
        const u = (t * 0.4) % 1
        const up = plate ? step(0.15, 0.4, u) * (1 - step(0.55, 0.8, u)) : 0
        p[0] = -0.75; p[2] = -0.2; p[1] = -1.05 - up * 0.95; p[3] = 0.2 + up * 0.45
        p[8] = plate ? 0.22 - up * 0.12 : 0; p[12] = 0.1
      }
      // Up into the picture when it is seen through your own eyes
      else p[1] = (pose === me.pose && inEyes() ? -1.6 : -1.1) + p[1] * 0.2
    }
    // Fishing from a chair, a kayak or a floaty: the arms as when standing, see Anim.fish
    if (pose.angling && !inHand) {
      p[0] = -0.95 + s(t * 0.8) * 0.02; p[1] = -1.15 + s(t * 0.8) * 0.02; p[2] = -0.5; p[3] = 0.14
      p[8] = 0.06; p[9] = -0.1 + s(t * 0.4) * 0.15
    }
    // The net scoop: down into the water before the feet, along the bottom and up again for a look
    const dip = (performance.now() - (pose.scoopAt ?? -1e9)) / 1000
    const dips = dip < 1.7 && pose.hold === 'scoopNet' && !inHand ? step(0, 0.3, dip) * (1 - step(0.75, 1.05, dip)) : 0
    if (dip < 1.7 && pose.hold === 'scoopNet' && !inHand) {
      const sweep = step(0.25, 0.8, dip)
      p[1] += (-0.95 - p[1]) * dips; p[3] += (0.55 - sweep * 1 - p[3]) * dips
      p[0] += (-0.7 - p[0]) * dips; p[2] += (-0.45 - p[2]) * dips
      p[8] = 0.15 + 0.2 * dips
    }
    // A kiss where they sit or lie: the legs and the hips stay, the shoulders and the head turn to the other one
    const kissTo = pose.kissTo
    if (kissTo) {
      const turn = Math.max(-1.7, Math.min(1.7, kissTo.turn))
      p[7] = 0; p[8] = 0.05 - Math.max(0, kissTo.lean) * 0.5; p[9] = turn * 0.4; p[10] = 0.2; p[12] = 0
      if (ph === PhoneBit.selfie) { p[0] = -0.5; p[2] = 0.1 }
    }
    // A hug: chest to chest, arms round the other one, each head past the other's. Where they sit or lie only the upper bodies turn
    const hug = pose.hug ?? 0
    if (hug) {
      const b = s(t * 1.6) * 0.03
      p[0] = -1.3 + b; p[1] = -1.12 + b; p[2] = -0.5; p[3] = 0.5
      p[8] = 0.12; p[9] = 0; p[10] = -0.22; p[12] = 0
      if (!kissTo) p[7] = hug * Math.PI / 2
      if (ph === PhoneBit.selfie) p[1] = -1.72
    }
    // A head on their shoulder, and theirs against it
    const rest = hug || kissTo ? null : pose.rest
    if (rest) { p[8] = 0.1; p[9] = rest.on ? rest.side * 0.12 : 0; p[10] = -rest.side * (rest.on ? 0.42 : 0.14) }
    let reachTo = BODY.arm
    let reachArm: 'L' | 'R' | null = null
    // Shoulder carry: the carrier holds the rider's shins in front of the chest; the rider's legs
    // straddle the head and hang down the front, with the rider's hands relaxed at their sides
    if (pose.link === 'carrier') { p[0] = p[1] = -0.8; p[2] = 0.12; p[3] = -0.12; p[8] = -0.05; p[12] = 0 }
    else if (pose.link === 'carried') {
      const up = p
      p = [-0.15, -0.15, -0.16, 0.16, -0.4, -0.4, 0, 0, 0.18, 0, 0, 0.4, 0.05]
      // Posing for the photobooth from up there: the arms and head only
      if (POSE_SET.has(a) || a === Anim.wave || a === Anim.cheer) for (const i of [0, 1, 2, 3, 8, 9, 10]) p[i] = up[i] ?? 0
      if (isBlaster(pose.hold)) {
        p[0] = -1.42 - pose.aim; p[1] = -1.5 - pose.aim; p[2] = -0.68; p[3] = 0.2
        p[7] = 0; p[8] = -pose.aim * 0.8 + 0.05; p[9] = -0.1; p[10] = -0.12
      }
    }
    // On the back of a rider's scooter: knees either side, hands on their waist
    else if (pose.link === 'pillion') p = [-1.05, -1.05, -0.18, 0.18, -1.38, -1.38, BIKE_SEAT + 0.1, 0, 0.02, s(t * 0.6) * 0.12, 0, 0.24, 0.05]
    // Cradling a cat against the chest: the left arm under it and across
    else if (pose.cradle) { p[0] = -1.2; p[2] = -0.95 }
    // Holding hands: each arm reaches across to meet the other halfway, a little in front
    else if (!hug && pose.grip && (pose.link === 'handL' || pose.link === 'handR')) {
      const left = pose.link === 'handL'
      const arm = left ? armL.current : armR.current
      if (arm.parent) {
        // Aim the arm at the spot where the two hands meet, so they touch whatever each one's size
        arm.parent.updateWorldMatrix(true, false)
        arm.parent.worldToLocal(grip.copy(pose.grip)).sub(arm.position)
        const len = grip.length()
        grip.divideScalar(len || 1)
        p[left ? 0 : 1] = Math.atan2(-grip.z, -grip.y)
        p[left ? 2 : 3] = Math.asin(Math.max(-1, Math.min(1, grip.x)))
        reachTo = Math.max(0.85, Math.min(1.35, len / -JOINT.hand))
        reachArm = left ? 'L' : 'R'
      }
    }
    // Pointing at a star, with a hand that is free
    const points = a !== Anim.point || strike ? null : pose.link !== 'handR' && !inHand ? 'R' : pose.link !== 'handL' ? 'L' : null
    if (points) {
      const arm = points === 'L' ? armL.current : armR.current
      const [x, y, z] = starNow()
      arm.parent!.updateWorldMatrix(true, false)
      arm.getWorldPosition(grip)
      grip.set(grip.x + x * 50, grip.y + y * 50, grip.z + z * 50)
      arm.parent!.worldToLocal(grip).sub(arm.position).normalize()
      p[points === 'L' ? 0 : 1] = Math.atan2(-grip.z, -grip.y)
      p[points === 'L' ? 2 : 3] = Math.asin(Math.max(-1, Math.min(1, grip.x)))
      p[9] = Math.max(-0.35, Math.min(0.35, grip.x * 0.6)); p[10] = 0
    }
    // Holding a kite's string: the hand goes towards it, but never behind the back, and the eyes follow
    const flies = pose.kite && pose.link !== 'handR' && !busy && !riding && ph === PhoneBit.away
    if (flies) {
      armR.current.parent!.updateWorldMatrix(true, false)
      armR.current.parent!.worldToLocal(grip.copy(pose.kite!)).sub(armR.current.position).normalize()
      const turn = Math.atan2(grip.x, Math.max(grip.z, 0.01))
      p[1] = -1.75 + s(t * 1.9) * 0.06; p[3] = Math.max(-0.75, Math.min(0.5, turn * 0.6))
      if (free && !strike) { p[8] = grip.z > 0 ? -0.32 : 0; p[9] = Math.max(-0.7, Math.min(0.7, turn)) }
    }
    // The selfie pose: the free hand and the head, on top of whatever the rest of the body does
    if (strike) {
      const [x, z, nod, yaw, tilt] = POSED[strike]
      p[0] = x; p[2] = z
      if (busy && ph === PhoneBit.selfie) { p[1] = -1.72; p[3] = -0.12 }
      // A head that leans on somebody stays there
      if (!rest) { p[8] = nod; p[9] = yaw; p[10] = tilt }
    }
    finger.current.forEach((f, i) => { if (f) f.visible = points === (i ? 'R' : 'L') })
    // Winding up to throw a stick
    if (pose.wind !== undefined) { p[1] = -1.9 - pose.wind * 1.1; p[3] = -0.15; p[7] -= pose.wind * 0.12 }
    const since = performance.now() - pose.kick
    // A melee swing: wind up over the right shoulder, chop down and across the body, then recover
    const melee = isMelee(pose.hold) && since < SWING_MS
    let chop = 0
    let swingW = 0
    if (melee) {
      const u = since / SWING_MS
      const sm = (x: number) => x * x * (3 - 2 * x)
      const lerp = (a0: number, b0: number, x: number) => a0 + (b0 - a0) * sm(Math.max(0, Math.min(1, x)))
      const base1 = p[1]
      const base3 = p[3]
      const base7 = p[7]
      if (u < 0.3) { const x = u / 0.3; p[1] = lerp(base1, -2.75, x); p[3] = lerp(base3, 0.55, x); p[7] = lerp(base7, 0.5, x); chop = lerp(0, -1.7, x) }
      else if (u < 0.55) { const x = (u - 0.3) / 0.25; p[1] = lerp(-2.75, -0.85, x); p[3] = lerp(0.55, -0.7, x); p[7] = lerp(0.5, -0.55, x); chop = lerp(-1.7, 1.7, x) }
      else { const x = (u - 0.55) / 0.45; p[1] = lerp(-0.85, base1, x); p[3] = lerp(-0.7, base3, x); p[7] = lerp(-0.55, base7, x); chop = lerp(1.7, 0, x) }
      swingW = u < 0.55 ? 1 : 1 - sm((u - 0.55) / 0.45)
      p[8] += Math.sin(u * Math.PI) * 0.15
      if (trailMat.current) trailMat.current.opacity = u > 0.32 && u < 0.7 ? Math.sin(((u - 0.32) / 0.38) * Math.PI) * 0.55 : 0
    } else {
      if (trailMat.current) trailMat.current.opacity = 0
      if (since < 260) p[1] = -2.6 + (since / 260) * 2.2
    }
    // A magazine change: the gun comes down and tips, the left hand pulls the old one, fetches a new one and slaps it in
    const nowMs = performance.now()
    const rl = isBlaster(pose.hold) && nowMs < pose.reloadUntil ? (nowMs - pose.reloadAt) / Math.max(1, pose.reloadUntil - pose.reloadAt) : -1
    const bell = rl >= 0 ? Math.sin(rl * Math.PI) : 0
    if (rl >= 0) {
      p[1] += bell * 0.75
      p[3] += bell * 0.15
      p[8] += bell * 0.4
      if (rl < 0.35) { const k = rl / 0.35; p[0] = p[0] + (-0.25 - p[0]) * k; p[2] = p[2] + (-0.3 - p[2]) * k }
      else if (rl < 0.75) { const k = (rl - 0.35) / 0.4; p[0] = -0.25 + (-0.95 - -0.25) * k; p[2] = -0.3 + (-0.8 - -0.3) * k }
      else { const k = (rl - 0.75) / 0.25; p[0] = -0.95 + (p[0] - -0.95) * k; p[2] = -0.8 + (p[2] - -0.8) * k }
    }
    mag.current.visible = rl >= 0.12 && rl < 0.72
    const recoil = Math.max(0, 1 - (performance.now() - pose.shot) / 110)
    const flinch = Math.max(0, 1 - (performance.now() - pose.hit) / 320)
    p[8] -= flinch * 0.35

    const k = 1 - Math.exp(-16 * dt)
    const ease = (cur: number, to: number) => cur + (to - cur) * k
    // The swing arm follows closely, or the chop would be smeared away
    const kSwing = 1 - Math.exp(-45 * dt)
    armL.current.rotation.x = ease(armL.current.rotation.x, p[0])
    armR.current.rotation.x = melee ? armR.current.rotation.x + (p[1] - armR.current.rotation.x) * kSwing : ease(armR.current.rotation.x, p[1])
    armL.current.rotation.z = ease(armL.current.rotation.z, p[2])
    armR.current.rotation.z = ease(armR.current.rotation.z, p[3])
    // Keep the finger-heart upright in the photo even while its arm is tilted.
    fheart.current.quaternion.copy(armL.current.quaternion).invert()
    legL.current.rotation.x = ease(legL.current.rotation.x, p[4])
    legR.current.rotation.x = ease(legR.current.rotation.x, p[5])
    body.current.position.y = ease(body.current.position.y, p[6] + RAISE)
    // A twirl winds the body round and round, so it is unwound to one turn before easing back
    if (a !== Anim.twirl && a !== Anim.headspin) body.current.rotation.y = Math.atan2(Math.sin(body.current.rotation.y), Math.cos(body.current.rotation.y))
    // The OTB dance spins whole turns: always ease the short way round to where it is now
    if (a === Anim.otb) p[7] = body.current.rotation.y + Math.atan2(Math.sin(p[7] - body.current.rotation.y), Math.cos(p[7] - body.current.rotation.y))
    body.current.rotation.y = ease(body.current.rotation.y, p[7])
    head.current.rotation.x = ease(head.current.rotation.x, p[8])
    head.current.rotation.y = ease(head.current.rotation.y, p[9] ?? 0)
    head.current.rotation.z = ease(head.current.rotation.z, p[10] ?? 0)
    legL.current.rotation.z = ease(legL.current.rotation.z, p[11] ?? 0)
    legR.current.rotation.z = ease(legR.current.rotation.z, -(p[11] ?? 0))
    // Whatever the arm does, the thing in the hand stays upright
    const aimed = isBlaster(pose.hold) && !inHand
    hand.current.rotation.x = -armR.current.rotation.x - (aimed ? pose.aim + recoil * 0.12 : 0) + (a === Anim.fish || pose.angling ? 0.85 + 0.03 * s(t * 1.3) : piping ? 0 : smoking ? -0.15 - 0.7 * raise : a === Anim.sip || sipping ? (sipping && a !== Anim.sit ? 1.2 : -0.2) - 0.9 * Math.max(0, s(t * 3.2)) : 0)
    hand.current.position.z = 0.02 - (aimed ? recoil * 0.07 : 0)
    hand.current.rotation.x += bell * 0.7
    hand.current.rotation.z = bell * -0.55
    if (dips) hand.current.rotation.x += dips * 2.05
    // Mid-swing the blade leads the arm instead of staying upright
    if (swingW > 0) hand.current.rotation.x = hand.current.rotation.x * (1 - swingW) + (chop - armR.current.rotation.x) * swingW
    const w = bend.current
    w.bow = ease(w.bow, a === Anim.kiss ? kissBend(pose.kissDip ?? 0, sizeOf(look.tall)) : a === Anim.bow ? 0.95 + s(t * 1.1) * 0.05 : dips * 0.6)
    w.turn = ease(w.turn, kissTo ? Math.max(-1.7, Math.min(1.7, kissTo.turn)) * 0.6 : 0)
    w.lean = ease(w.lean, kissTo ? kissTo.lean : hug ? 0.1 : rest?.on ? 0.2 : 0)
    if (kissTo) w.side = kissTo.turn
    else if (hug) w.side = Math.PI / 2
    else if (rest) w.side = rest.side * Math.PI / 2
    waist.current.quaternion.setFromAxisAngle(axis.set(Math.cos(w.side), 0, -Math.sin(w.side)), w.lean).multiply(spin.setFromEuler(bent.set(w.bow, w.turn, 0)))
    lean.current = ease(lean.current, p[12] ?? 0)
    // Flying flat turns the body round its feet, so it is drawn back to stay over its own shadow
    body.current.position.z = ease(body.current.position.z, a === Anim.fly || (a === Anim.swim && pose.strokes) ? -0.75 : pose.under ? -0.4 : 0)
    body.current.rotation.x = lean.current - flinch * 0.16
    // A little squash on landing
    const squash = Math.max(0, 1 - (performance.now() - pose.land) / 180)
    body.current.scale.set(1 + squash * 0.05, 1 - squash * 0.09, 1 + squash * 0.05)
    // A held hand stretches the arm a little when the other one is far or tall
    const lb = bulkOf(look.wide) ** 0.75
    armL.current.scale.y = reachArm === 'L' ? reachTo : BODY.arm
    // In your own selfie the arm reaches all the way to the lens
    if (pose.hidePhone && selfieHold.reach) {
      const k = sizeOf(look.tall)
      // The hand grips the phone below and outside the lens, nearly level with it, so it holds the
      // camera from the third-person view but stays just out of the selfie's own frame
      const L = selfieHold
      lens.set((-L.side - GRIP.side) / k - armR.current.position.x, (L.up - GRIP.down + cam.pitch * 0.4) / k - RAISE - JOINT.shoulder, (L.out - GRIP.back) / k)
      const len = lens.length()
      lens.divideScalar(len)
      armR.current.rotation.set(Math.atan2(-lens.z, -lens.y), 0, Math.asin(Math.max(-1, Math.min(1, lens.x))))
      const reach = len / (-JOINT.hand + 0.03)
      armR.current.scale.set(BODY.limb * 0.9, reach, BODY.limb * 0.9)
    } else armR.current.scale.set(BODY.limb * lb, reachArm === 'R' ? reachTo : BODY.arm, BODY.limb * lb)
    if (pose.kite) {
      hand.current.updateWorldMatrix(true, false)
      ;(pose.string ??= new THREE.Vector3()).setFromMatrixPosition(hand.current.matrixWorld)
    } else pose.string = null
    bar.current.visible = a === Anim.lift
    if (a === Anim.lift) bar.current.position.set(0, JOINT.shoulder - Math.cos(armL.current.rotation.x) * 0.52 * BODY.arm, -Math.sin(armL.current.rotation.x) * 0.52 * BODY.arm)
    for (const g of skates.current) if (g) g.visible = riding && pose.hold === 'skates'
    // Rice beer: the eyes turn to spinning spirals for a while
    const dz = (pose.drunkUntil ?? 0) > nowMs
    dizzy.current.visible = dz
    if (dz) dizzy.current.children.forEach((c, i) => { c.rotation.z = (i ? -1 : 1) * t * 9 })
    // The exhale: a few soft puffs out of the mouth, drifting up and away
    const showPuffs = smoking || su < 4.2
    puffs.current.visible = showPuffs
    if (showPuffs) puffs.current.children.forEach((c, i) => {
      const age = su - 1.95 - i * 0.11
      const sp = c as THREE.Sprite
      if (age <= 0 || age > 1.7) { sp.visible = false; return }
      sp.visible = true
      sp.position.set(Math.sin(i * 2.3 + age * 2) * 0.05 * age + 0.03, MOUTH + age * 0.32, 0.16 + age * 0.42)
      sp.scale.setScalar(0.06 + age * 0.24)
      ;(sp.material as THREE.SpriteMaterial).opacity = 0.5 * (1 - age / 1.7) * Math.min(1, age * 6)
    })
    // A blink every few seconds
    face.current.geometry = (a === Anim.kiss || kissTo || hug || a === Anim.doze || (t * 0.31) % 1 > 0.965 ? SHUT : OPEN)[look.head]
    if (pipe.current) pipe.current.visible = piping
    vest.current.visible = (!!pose.aboard && !isFloaty(pose.aboard)) || (a === Anim.swim && !pose.under) || a === Anim.paddle
    if (mask.current) mask.current.visible = !!pose.dive
    if (tube.current) tube.current.visible = pose.dive === 'snorkel'
    if (tank.current) tank.current.visible = pose.dive === 'gear'
    for (const f of fins.current) if (f) f.visible = pose.dive === 'gear'
    if (horn.current) horn.current.visible = a === Anim.horn
    if (dish.current) {
      dish.current.visible = !!pose.table
      const k = sizeOf(look.tall)
      dish.current.position.set(0, (RUAI_TABLE.h - SEAT_H) / k, (RUAI_TABLE.bench - RUAI_TABLE.w / 2 + 0.24) / k)
    }
    if (item.current) item.current.visible = !pose.table && (!inHand || pro) && !riding && !busy && ((a !== Anim.lie && a !== Anim.point) || sipping) && pose.hold !== 'guitar'
    // The guitar hangs on its strap across the body, so it can be played
    if (strap.current) strap.current.visible = !riding && !busy && pose.link !== 'carried'
    if (mobile.current) mobile.current.visible = inHand && !pro && !pose.hidePhone
    if (wheels.current) wheels.current.visible = riding
    // The V shows on a plain selfie and the Korean V; the finger heart has its own little heart
    peace.current.visible = strike ? strike === Anim.kpeace : ph === PhoneBit.selfie ? !POSE_SET.has(a) || a === Anim.kpeace : a === Anim.kpeace
    const hearts = strike || a
    fheart.current.visible = hearts === Anim.fingerHeart || hearts === Anim.heart
    // The one held up beside the head is a big one
    fheart.current.scale.setScalar(hearts === Anim.heart ? 3 : 1)
  })

  const torso = useRef<THREE.Group>(null)
  const limbs = { torso, head, armL, armR, legL, legR }
  const figure = useJointed(geo, () => LIMBS.map((l) => limbs[l].current), ROOM)
  // Your own, for the view through its eyes
  useEffect(() => {
    if (pose !== me.pose || !figure) return
    const undo = ownFigure(figure)
    const h = (own_.head = head.current)
    return () => { undo(); if (own_.head === h) own_.head = null }
  }, [figure, pose])
  // Past what the clothes are cut for, the whole figure is stretched wider or thinner
  const bulk = bulkOf(look.wide)
  const limbBulk = bulk ** 0.75
  const x = (JOINT.shoulderX * girthOf(look.wide) + (look.outer === 'none' ? 0 : 0.016)) * bulk
  const legScale: [number, number, number] = [0.96 * limbBulk, BODY.leg, 0.96 * limbBulk]
  const skate = (i: number) => (g: THREE.Group | null) => { skates.current[i] = g }
  return (
    <group scale={sizeOf(look.tall)} userData={WHOLE}>
      <primitive object={figure!} dispose={null} />
      {hold && RIDES[hold] && hold !== 'skates' && <group ref={wheels} visible={false}><Bake k={hold}><Vehicle item={hold} /></Bake></group>}
      {hold === RUAI_PLATE && <group ref={dish} visible={false}><HeldItem item={hold} plate={plate} /></group>}
      <group ref={puffs} visible={false}>{puffMat.map((m, i) => <sprite key={i} material={m} visible={false} />)}</group>
      <group ref={body}>
        <group ref={legL} position={[JOINT.hipX * bulk, JOINT.hip, 0]} scale={legScale}><group ref={skate(0)} visible={false} position-y={-JOINT.hip}><Bake k="skate"><Skate /></Bake></group><group ref={(g) => { fins.current[0] = g }} visible={false} position-y={-JOINT.hip}><Bake k="fin"><Fin /></Bake></group></group>
        <group ref={legR} position={[-JOINT.hipX * bulk, JOINT.hip, 0]} scale={legScale}><group ref={skate(1)} visible={false} position-y={-JOINT.hip}><Bake k="skate"><Skate /></Bake></group><group ref={(g) => { fins.current[1] = g }} visible={false} position-y={-JOINT.hip}><Bake k="fin"><Fin /></Bake></group></group>
        <group ref={waist} position-y={JOINT.hip}>
        <group position-y={-JOINT.hip}>
        <group ref={torso} scale={[bulk, 1, bulk ** 1.15]} />
        <group ref={vest} visible={false} scale={[bulk * girthOf(look.wide), 1, bulk ** 1.15]}><Bake k="vest"><LifeVest /></Bake></group>
        <group ref={tank} visible={false} scale={[bulk * girthOf(look.wide), 1, bulk ** 1.15]}><Bake k="tank"><TankPack /></Bake></group>
        {hold === 'guitar' && <group ref={strap} position={[-0.06, 0.92 - RAISE, 0.12 + 0.15 * bulk]} rotation-z={-1.15}><Bake k="guitar"><Guitar c="#e5383b" /></Bake></group>}
        <group ref={bar} visible={false}><Bake k="barbell"><Cyl s={[0.035, 1.5, 0.035]} rotation-z={Math.PI / 2} c="#9aa6b2" />{[1, -1].map((k) => <Cyl key={k} s={[0.34, 0.07, 0.34]} at={[k * 0.62, 0, 0]} rotation-z={Math.PI / 2} c="#1b1c20" />)}</Bake></group>
        {look.back === 'lantern' && <Lantern />}
        {look.back === 'aurora' && <AuroraWings />}
        <group ref={armL} position={[x, JOINT.shoulder, 0]} scale={[BODY.limb * limbBulk, BODY.arm, BODY.limb * limbBulk]}>
          <group ref={mag} visible={false} position={[0, JOINT.hand - 0.06, 0.04]} scale={[1.1, 0.95, 1.1]}>
            <Bake k="mag"><Box s={[0.07, 0.16, 0.1]} at={[0, 0, 0]} c="#2a303b" /><Box s={[0.074, 0.03, 0.104]} at={[0, 0.07, 0]} c="#5fe9ff" glow={0.6} /></Bake>
          </group>
          <mesh ref={(m) => { finger.current[0] = m }} visible={false} geometry={INDEX} material={skinMat(GLOVED.has(look.hands) ? look.colors.hands ?? COLORS.hands![0] : look.skin)} position={[0, JOINT.hand - 0.075, 0.01]} />
          <group ref={peace} visible={false} position={[0, JOINT.hand - 0.03, 0]}>
            {[1, -1].map((s) => <mesh key={s} geometry={FINGER} material={skinMat(GLOVED.has(look.hands) ? look.colors.hands ?? COLORS.hands![0] : look.skin)} position={[0.017 * s, -0.035, 0.01]} rotation-z={0.24 * s} />)}
          </group>
          <group ref={fheart} visible={false} position={[0, JOINT.hand - 0.07, 0.06]}>
            <Bake k="fheart">{[1, -1].map((k) => <Ball key={k} s={[0.035, 0.035, 0.02]} at={[k * 0.014, 0.01, 0]} c="#ff3b6b" glow={0.8} />)}<Box s={[0.03, 0.03, 0.018]} at={[0, -0.006, 0]} rotation-z={Math.PI / 4} c="#ff3b6b" glow={0.8} /></Bake>
          </group>
        </group>
        {hold && isMelee(hold) && (
          // The swoosh a blade leaves in the air, from over the shoulder down in front
          <group position={[-x, JOINT.shoulder, 0]} rotation={[0, -Math.PI / 2, 0.35]}>
            <mesh renderOrder={4}><ringGeometry args={[0.55, 1.05 + (hold === 'knife' ? -0.3 : 0), 28, 1, -0.9, 2.9]} /><meshBasicMaterial ref={trailMat} color="#e6f7ff" transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} forceSinglePass blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
          </group>
        )}
        <group ref={armR} position={[-x, JOINT.shoulder, 0]}>
          <mesh ref={(m) => { finger.current[1] = m }} visible={false} geometry={INDEX} material={skinMat(GLOVED.has(look.hands) ? look.colors.hands ?? COLORS.hands![0] : look.skin)} position={[0, JOINT.hand - 0.075, 0.01]} />
          <group ref={hand} position={[0, JOINT.hand, 0.02]}>
            {hold && <group ref={item} scale={0.9}><HeldItem item={hold} kit={kit} plate={plate} beam={beam} kite={kiteSeedOf({ tag, phone })} up={(phone & PhoneBit.kite) !== 0} /></group>}
            {look.legend === 'lal' && <group ref={pipe} visible={false}><Bake k="pipe"><Pipe /></Bake></group>}
            {look.legend === 'lalruanga' && <group ref={horn} visible={false}><Bake k="horn"><Horn /></Bake></group>}
            {phone % PhoneBit.kite > 0 && <group ref={mobile} scale={0.8}><Mobile light={(phone & PhoneBit.light) !== 0} glow={(phone & 3) !== PhoneBit.selfie} /></group>}
          </group>
        </group>
        <group ref={head} position={[0, JOINT.neck, 0]} scale={BODY.head * headScale(look.headSize)}>
          <mesh ref={face} geometry={OPEN[look.head]} material={faceOf(look)} />
          {mole && <mesh geometry={MOLE} material={moleMat} position={cheek(look.head)} />}
          <group ref={mask} visible={false} position={maskAt(look.head)}><Bake k="mask"><DiveMask /></Bake><group ref={tube} visible={false}><Bake k="tube"><Tube /></Bake></group></group>
          <group ref={dizzy} visible={false}>
            {[1, -1].map((s) => { const [x, y, z] = eyeSpot(look.head); return <mesh key={s} geometry={SPIRAL_GEO} material={spiralMat_()} position={[x * s, y, z]} rotation={[0, Math.atan2(x * s, z) * 0.9, 0]} /> })}
          </group>
        </group>
        </group>
        </group>
      </group>
    </group>
  )
}
/** The khuavang chhinchhiah, on the cheek of whoever broke Khuavang's silence. */
const MOLE = new THREE.SphereGeometry(0.019, 10, 8).scale(1, 1, 0.55)
function cheek(head: AvatarLook['head']): P3 {
  const was = shape.now
  shape.now = head
  const p = skull(38, 112, 0.006)
  shape.now = was
  return p
}
const moleMat = new THREE.MeshBasicMaterial({ color: '#fff08a', toneMapped: false })
/** How wide the width slider makes the shoulders. The clothes follow from wardrobe.ts. */
export const girthOf = (wide: number | undefined) => 0.86 + (wide ?? 10) * 0.014
/** From one draw on the pipe to the next. */
const PIPE_MS = 8600
/** The vaibel: a bamboo bowl on a thin bamboo stem, with a glowing pinch of tobacco. The stem points back at the mouth. */
function Pipe() {
  return (
    <>
      <Cyl s={[0.018, 0.24, 0.018]} at={[0, 0.045, -0.04]} rotation-x={-1.25} c="#d9b36a" />
      <Cyl s={[0.05, 0.1, 0.05]} at={[0, 0.035, 0.1]} c="#b98a45" />
      <Cyl s={[0.056, 0.014, 0.056]} at={[0, 0.08, 0.1]} c="#7d5a2c" />
      <Cyl s={[0.056, 0.012, 0.056]} at={[0, 0.0, 0.1]} c="#7d5a2c" />
      <Ball s={[0.04, 0.02, 0.04]} at={[0, 0.088, 0.1]} c="#ff7a2e" glow={1} />
    </>
  )
}
/** Hrangsaipuia's bull horn, at the lips: the same as the one at his side, see legends.ts. */
function Horn() {
  return (
    <>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const a = i * 0.2
        return <Ball key={i} s={[0.05 + i * 0.019, 0.05 + i * 0.019, 0.12]} at={[0, 0.02 + Math.sin(a) * a * 0.17, -0.05 + i * 0.07]} rotation-x={-a * 0.75} c={i === 2 || i === 5 ? '#e0a53a' : '#4a3427'} />
      })}
      <Ball s={[0.15, 0.15, 0.03]} at={[0, 0.225, 0.42]} rotation-x={-0.95} c="#1d130d" />
    </>
  )
}
/** Strokes of a paddle or an oar, in radians a second. */
export const STROKE = 3.1
/** The life jacket on the chest: bright orange, with pale bands and two straps. */
function LifeVest() {
  return (
    <>
      <Cyl s={[0.5, 0.42, 0.4]} at={[0, 1.0, 0]} c="#ff6a1f" />
      {[0.9, 1.08].map((y) => <Cyl key={y} s={[0.515, 0.045, 0.415]} at={[0, y, 0]} c="#fff3d0" glow={0.12} />)}
      <Cyl s={[0.36, 0.1, 0.34]} at={[0, 1.24, -0.01]} c="#ff6a1f" />
      <Box s={[0.02, 0.4, 0.02]} at={[0, 1.0, 0.2]} c="#7a2c10" />
      {[0.86, 0.99, 1.13].map((y) => <Box key={y} s={[0.08, 0.035, 0.03]} at={[0, y, 0.2]} c="#22262e" />)}
    </>
  )
}
/** Where the mask sits: before the eyes. */
const maskAt = (head: AvatarLook['head']): P3 => { const [, y, z] = eyeSpot(head); return [0, y, z] }
/** Two panes in a black frame with a strap round the head. `Tube` is the snorkel beside it, with its mouthpiece. */
function DiveMask() {
  return (
    <>
      <Box s={[0.29, 0.15, 0.07]} at={[0, 0, 0.02]} c="#1d2330" />
      {[1, -1].map((k) => <Box key={k} s={[0.12, 0.105, 0.02]} at={[k * 0.068, 0.002, 0.052]} c="#8fe0f0" glow={0.25} />)}
      <Box s={[0.05, 0.07, 0.07]} at={[0, -0.075, 0.03]} c="#1d2330" />
      {[1, -1].map((k) => <Box key={k} s={[0.02, 0.05, 0.3]} at={[k * 0.165, 0, -0.12]} c="#22262e" />)}
    </>
  )
}
function Tube() {
  return (
    <>
      <Cyl s={[0.035, 0.5, 0.035]} at={[0.19, 0.12, -0.02]} rotation-x={-0.25} c="#ff7a1f" />
      <Cyl s={[0.04, 0.06, 0.04]} at={[0.19, 0.38, -0.085]} rotation-x={-0.25} c="#fff3d0" />
      <Cyl s={[0.032, 0.2, 0.032]} at={[0.1, -0.13, 0.035]} rotation-z={Math.PI / 2} c="#ff7a1f" />
    </>
  )
}
/** The tank on the back with its straps, and the hose over the shoulder to the mouth. */
function TankPack() {
  return (
    <>
      <Cyl s={[0.2, 0.46, 0.2]} at={[0, 1.02, -0.27]} c="#f2b632" /><Ball s={[0.2, 0.16, 0.2]} at={[0, 1.25, -0.27]} c="#f2b632" /><Ball s={[0.2, 0.12, 0.2]} at={[0, 0.79, -0.27]} c="#1d2330" />
      {[0.9, 1.12].map((y) => <Cyl key={y} s={[0.208, 0.035, 0.208]} at={[0, y, -0.27]} c="#1d2330" />)}
      <Cyl s={[0.05, 0.08, 0.05]} at={[0, 1.36, -0.27]} c="#9aa6b2" /><Cyl s={[0.04, 0.12, 0.04]} at={[0, 1.38, -0.27]} rotation-z={Math.PI / 2} c="#c9d2da" />
      <Cyl s={[0.5, 0.36, 0.4]} at={[0, 1.02, 0]} c="#22303c" />
      {[1, -1].map((k) => <Box key={k} s={[0.06, 0.34, 0.03]} at={[k * 0.13, 1.06, 0.195]} c="#1f8fa8" />)}
      <Box s={[0.12, 0.05, 0.03]} at={[0, 0.9, 0.2]} c="#c9d2da" />
    </>
  )
}
/** A long blade on the foot. */
function Fin() {
  return <><Box s={[0.13, 0.07, 0.22]} at={[0, 0.045, 0.04]} c="#14606f" /><Box s={[0.2, 0.022, 0.4]} at={[0, 0.025, 0.32]} rotation-x={0.12} c="#1f8fa8" /><Box s={[0.24, 0.016, 0.1]} at={[0, 0, 0.52]} rotation-x={0.12} c="#5fd3e8" /></>
}
/** A rod from its handle up: blanks of bamboo, or something that shines. */
function RodBody({ c, grip, ring, reel }: { c: string; grip: string; ring: string; reel?: string }) {
  return (
    <>
      <Cyl s={[0.05, 0.42, 0.05]} at={[0, 0.02, 0]} c={grip} />
      {[[0.032, 0.7, 0.58], [0.024, 0.7, 1.25], [0.014, 0.75, 1.95]].map(([d, l, y]) => <Cyl key={y} s={[d, l, d]} at={[0, y, 0]} c={c} />)}
      {[0.24, 0.92, 1.6, 2.3].map((y, i) => <Cyl key={y} s={[0.045 - i * 0.008, 0.03, 0.045 - i * 0.008]} at={[0, y, 0]} c={ring} />)}
      {reel && <><Cyl s={[0.1, 0.07, 0.1]} at={[0, 0.16, 0.07]} rotation-z={Math.PI / 2} c={reel} /><Cyl s={[0.06, 0.09, 0.06]} at={[0, 0.16, 0.07]} rotation-z={Math.PI / 2} c="#f4f2ec" /><Box s={[0.05, 0.015, 0.015]} at={[0.07, 0.19, 0.07]} c="#22262e" /></>}
    </>
  )
}
/** A bamboo pole with a hoop, and a bag of fine net that hangs from it. */
function ScoopNet() {
  return (
    <>
      <Cyl s={[0.038, 1.15, 0.038]} at={[0, 0.38, 0]} c="#c9a25a" />{[0.05, 0.4, 0.75].map((y) => <Cyl key={y} s={[0.046, 0.02, 0.046]} at={[0, y, 0]} c="#8a6a34" />)}
      {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <Box key={i} s={[0.1, 0.022, 0.022]} at={[Math.sin(a) * 0.17, 1.12 - Math.cos(a) * 0.17, 0]} rotation-z={a} c="#3a4048" /> })}
      <Ball s={[0.32, 0.32, 0.12]} at={[0, 1.12, -0.04]} c="#9dbdb8" /><Ball s={[0.25, 0.27, 0.24]} at={[0, 1.09, -0.12]} c="#b8d6d2" /><Ball s={[0.15, 0.18, 0.2]} at={[0, 1.04, -0.2]} c="#c8e0dc" />
      {[-0.1, -0.035, 0.035, 0.1].map((d) => { const l = 2 * Math.sqrt(0.16 ** 2 - d * d); return <group key={d} position={[0, 1.12, 0.022]}><Box s={[0.007, l, 0.007]} at={[d, 0, 0]} c="#eef7f4" /><Box s={[l, 0.007, 0.007]} at={[0, d, 0]} c="#eef7f4" /></group> })}
    </>
  )
}
/** Rolled up small under the arm: it is blown up at the water. */
function FloatyBag({ c, d, wide = 1 }: { c: string; d: string; wide?: number }) {
  const w = 0.13 * wide
  return (
    <group rotation-x={-0.4}>
      {[-1.5, -0.5, 0.5, 1.5].map((k) => <Ball key={k} s={[0.12, 0.09, 0.5]} at={[(k * w) / 1.6, 0, 0]} c={Math.abs(k) > 1 ? c : d} />)}
      <Ball s={[w * 2.2, 0.13, 0.14]} at={[0, 0.03, -0.22]} c={c} /><Cyl s={[0.05, 0.03, 0.05]} at={[0, 0.06, 0.12]} c={c} />
    </group>
  )
}
/** A small one for the hand: the real one goes into the water. */
function KayakBag({ c, d }: { c: string; d: string }) {
  return (
    <group rotation-x={-0.5}>
      <Ball s={[0.22, 0.16, 0.95]} at={[0, 0, 0]} c={c} /><Ball s={[0.13, 0.08, 0.34]} at={[0, 0.055, 0]} c="#1d2330" /><Box s={[0.03, 0.01, 0.8]} at={[0, 0.082, 0]} c={d} />
      <Cyl s={[0.022, 0.9, 0.022]} at={[0.13, 0.05, 0]} rotation-x={Math.PI / 2} c="#d9c08a" />{[-0.46, 0.46].map((z) => <Ball key={z} s={[0.09, 0.02, 0.17]} at={[0.13, 0.05, z]} c={d} />)}
    </group>
  )
}
/** One roller skate, under a foot. */
function Skate() {
  return (
    <>
      <Box s={[0.1, 0.035, 0.26]} at={[0.004, 0.06, 0.035]} c="#ff5dc8" />
      {[-0.07, 0.03, 0.13].map((z) => <Cyl key={z} s={[0.07, 0.1, 0.07]} at={[0.004, 0.028, z]} rotation-z={Math.PI / 2} c="#5fe9ff" glow={1} />)}
    </>
  )
}
/** The fingers of a V are the color of the glove. */
const GLOVED = new Set(['mittens', 'gloves', 'opera'])
const FINGER = new THREE.CapsuleGeometry(0.0115, 0.05, 3, 8)
const INDEX = new THREE.CapsuleGeometry(0.014, 0.075, 3, 8)
const skins = new Map<string, THREE.Material>()
const skinMat = (c: string) => skins.get(c) ?? skins.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!

/** Floats by the left shoulder, a beat behind. */
function Lantern() {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.position.set(0.5 + Math.sin(t * 0.9) * 0.06, 1.55 + Math.sin(t * 1.7) * 0.07, -0.16 + Math.cos(t * 0.7) * 0.08)
    ref.current.rotation.set(0, Math.sin(t * 0.8) * 0.4, Math.sin(t * 1.7) * 0.1)
  })
  return (
    <group ref={ref}>
      <Bake k="lantern">
        <Ball s={[0.19, 0.21, 0.19]} c="#ffcf7a" glow={1} />
        {[-0.1, 0.1].map((y) => <Cyl key={y} s={[0.12, 0.025, 0.12]} at={[0, y, 0]} c="#8a2a1c" />)}
        {[1, -1].map((x) => <Ball key={x} s={[0.026, 0.034, 0.02]} at={[x * 0.04, 0.012, 0.088]} c="#3a1a10" glow={0.2} />)}
        <Cyl s={[0.014, 0.09, 0.014]} at={[0, -0.15, 0]} c="#c83313" />
      </Bake>
      <sprite material={lampMat} scale={0.75} raycast={() => null} />
    </group>
  )
}
/** Four feathers of light on each side. They open and close slowly. */
const FEATHER = new THREE.PlaneGeometry(1, 1, 10, 1).translate(0.5, 0, 0)
const wingMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 p; uniform float t; void main(){ p = uv; vec3 q = position; q.y *= sin((.08 + uv.x * .92) * 3.1416) * (1. - uv.x * .35); q.z -= uv.x * uv.x * .25; q.y += sin(uv.x * 5. - t * 2.) * .05 * uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }',
  fragmentShader: `varying vec2 p; uniform float t;
    vec3 hue(float h){ return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
    void main(){ float e = 1. - abs(p.y * 2. - 1.); float streak = .6 + .4 * sin(p.y * 40. + sin(p.x * 6. - t * 1.6) * 3.);
    gl_FragColor = vec4(mix(hue(.42 + p.x * .42 + .05 * sin(t * .6)), vec3(1.), .25), pow(e, .7) * streak * smoothstep(.02, .4, p.x) * (1. - p.x * .45) * .8); }`,
})
function AuroraWings() {
  const sides = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    wingMat.uniforms.t.value = clock.elapsedTime
    const flap = Math.sin(clock.elapsedTime * 1.5) * 0.16
    sides.current.forEach((g, i) => { if (g) g.rotation.y = (i ? Math.PI - 0.5 - flap : 0.5 + flap) })
  })
  return (
    <>
      {[0, 1].map((i) => (
        <group key={i} ref={(g) => { sides.current[i] = g }} position={[i ? -0.06 : 0.06, 1.12, -0.17]}>
          {[[0.85, 0.78], [0.35, 0.9], [-0.15, 0.72], [-0.6, 0.5]].map(([a, l]) => <mesh key={a} geometry={FEATHER} material={wingMat} rotation-z={a} scale={[l, 0.24, 1]} raycast={() => null} renderOrder={3} />)}
        </group>
      ))}
    </>
  )
}

const glowTex = (() => {
  const { g, tex } = makeCanvas(128, 128)
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.12, 'rgba(240,248,255,.85)')
  r.addColorStop(0.4, 'rgba(190,220,255,.12)')
  r.addColorStop(1, 'rgba(190,220,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return tex
})()
const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
const lampMat = new THREE.SpriteMaterial({ map: glowTex, color: '#ffb450', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
const rayMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying float v; void main(){ v = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(.8, .9, 1., v * v * .07); }',
})
const rayGeo = new THREE.CylinderGeometry(0.03, 0.5, 2.2, 14, 1, true).translate(0, -1.1, 0).rotateX(-Math.PI / 2)

/** A phone, held upright. The screen faces its owner (-z) and the flash faces away. */
function Mobile({ light, glow }: { light: boolean; glow: boolean }) {
  return (
    <group position={[0, 0.1, 0.04]}>
      <Bake k="phone">
        <Box s={[0.2, 0.38, 0.035]} c="#11161e" />
        <Box s={[0.175, 0.345, 0.01]} at={[0, 0, -0.016]} c="#9fdcff" glow={1} />
        <Box s={[0.07, 0.07, 0.02]} at={[0.05, 0.12, 0.02]} c="#39465a" />
        <Box s={[0.03, 0.03, 0.02]} at={[0.05, 0.135, 0.028]} c="#ffffff" glow={1} />
      </Bake>
      {light && (
        <group position={[0.05, 0.135, 0.05]}>
          {glow && <sprite material={glowMat} scale={0.42} raycast={() => null} renderOrder={6} />}
          <mesh geometry={rayGeo} material={rayMat} raycast={() => null} renderOrder={5} />
        </group>
      )}
    </group>
  )
}

/** Wheels on the ground, pointing along +z. */
function Vehicle({ item }: { item: ItemId }) {
  if (item === 'miniCar' || item === 'car' || item === 'sedan' || item === 'convertible' || item === 'suv') return <RoadCar item={item} />
  if (item === 'hoverboard')
    return (
      <>
        <Box s={[0.36, 0.05, 0.92]} at={[0, 0.2, 0]} c="#1d2530" />
        <Box s={[0.34, 0.02, 0.86]} at={[0, 0.235, 0]} c="#8a7bff" glow={0.5} />
        <Box s={[0.3, 0.02, 0.8]} at={[0, 0.17, 0]} c="#5fe9ff" glow={1} />
        {[1, -1].map((k) => <Ball key={k} s={[0.16, 0.05, 0.16]} at={[0, 0.15, k * 0.3]} c="#c9f6ff" glow={1} />)}
      </>
    )
  const wheel = (x: number, z: number, d: number, w: number) => <Cyl key={`${x}${z}`} s={[d, w, d]} at={[x, d / 2, z]} rotation-z={Math.PI / 2} c="#f2f5f7" />
  if (item === 'skateboard')
    return (
      <>
        <Box s={[0.3, 0.04, 0.8]} at={[0, 0.115, 0]} c="#e5383b" />
        <Box s={[0.28, 0.02, 0.78]} at={[0, 0.14, 0]} c="#17202c" />
        {[1, -1].map((k) => <Box key={k} s={[0.3, 0.04, 0.2]} at={[0, 0.145, k * 0.48]} rotation-x={-k * 0.35} c="#e5383b" />)}
        {[-0.11, 0.11].flatMap((x) => [-0.28, 0.28].map((z) => wheel(x, z, 0.1, 0.06)))}
      </>
    )
  if (item === 'bike' || item === 'cityBike') return <Bike />
  return (
    <>
      <Box s={[0.2, 0.05, 0.85]} at={[0, 0.11, -0.05]} c="#2f6fed" />
      <Box s={[0.18, 0.02, 0.7]} at={[0, 0.14, -0.08]} c="#17202c" />
      <Cyl s={[0.05, 0.9, 0.05]} at={[0, 0.55, 0.42]} rotation-x={-0.12} c="#dfe7ee" />
      <Box s={[0.62, 0.05, 0.05]} at={[0, 1, 0.37]} c="#17202c" />
      {[1, -1].map((x) => <Box key={x} s={[0.14, 0.07, 0.07]} at={[x * 0.27, 1, 0.37]} c="#ff5dc8" />)}
      <Box s={[0.1, 0.08, 0.06]} at={[0, 0.86, 0.43]} c="#ffe9a8" glow={1} />
      {wheel(0, 0.46, 0.18, 0.05)}{wheel(0, -0.45, 0.18, 0.05)}
    </>
  )
}

/** Small, readable road vehicles, sized to sit around the rider while they drive. */
function RoadCar({ item }: { item: Extract<ItemId, 'miniCar' | 'car' | 'sedan' | 'convertible' | 'suv'> }) {
  const color = item === 'miniCar' ? '#f2b544' : item === 'sedan' ? '#5d87b8' : item === 'convertible' ? '#d65355' : item === 'suv' ? '#397c68' : '#d6e0e7'
  const long = item === 'miniCar' ? 1.45 : item === 'suv' ? 1.9 : 1.72
  const wide = item === 'suv' ? 1.12 : 0.98
  const wheel = (x: number, z: number) => <Cyl key={`${x}:${z}`} s={[0.36, 0.15, 0.36]} at={[x, 0.25, z]} rotation-z={Math.PI / 2} c="#20252b" />
  const open = item === 'convertible'
  return <group>
    <Box s={[wide, 0.34, long]} at={[0, 0.49, 0]} c={color} />
    <Box s={[wide * 0.74, open ? 0.12 : 0.42, long * 0.48]} at={[0, open ? 0.7 : 0.82, -0.06]} c={open ? '#1b2b36' : '#83bfd0'} />
    <Box s={[wide * 0.72, 0.08, 0.12]} at={[0, 0.53, long * 0.48]} c="#f7e6a5" glow={0.12} />
    <Box s={[wide * 0.72, 0.08, 0.12]} at={[0, 0.53, -long * 0.48]} c="#ed6871" />
    {[-1, 1].flatMap((x) => [-1, 1].map((z) => wheel(x * (wide / 2), z * (long * 0.32))))}
    {item !== 'convertible' && <Box s={[wide * 0.52, 0.035, long * 0.38]} at={[0, 1.05, -0.03]} c="#dcecf0" />}
  </group>
}

/** How far the body comes down to sit on the work scooter. */
const BIKE_SEAT = -0.14
/** The rider's motor scooter: yellow, with a long seat for two and a delivery box behind it. */
export function Bike() {
  const y = HELMET
  const dark = '#23262d'
  return (
    <>
      {[-0.68, 0.72].map((z) => <group key={z}><Cyl s={[0.46, 0.13, 0.46]} at={[0, 0.23, z]} rotation-z={Math.PI / 2} c="#15171b" /><Cyl s={[0.24, 0.14, 0.24]} at={[0, 0.23, z]} rotation-z={Math.PI / 2} c="#c3cad3" /></group>)}
      {/* Mudguards, the board for the feet and the body under the seat */}
      <Box s={[0.18, 0.05, 0.42]} at={[0, 0.49, 0.72]} c={y} />
      <Box s={[0.36, 0.09, 0.62]} at={[0, 0.27, 0.2]} c={dark} />
      <Box s={[0.32, 0.3, 0.86]} at={[0, 0.46, -0.46]} c={y} />
      <Box s={[0.34, 0.06, 0.88]} at={[0, 0.34, -0.46]} c="#f6f4ee" />
      <Box s={[0.3, 0.1, 0.98]} at={[0, 0.65, -0.42]} c={dark} />
      {/* The front shield, the lamp and the bars */}
      <Box s={[0.42, 0.62, 0.07]} at={[0, 0.6, 0.52]} rotation-x={-0.2} c={y} />
      <Box s={[0.14, 0.5, 0.075]} at={[0, 0.6, 0.525]} rotation-x={-0.2} c="#f6f4ee" />
      <Cyl s={[0.07, 0.8, 0.07]} at={[0, 0.62, 0.6]} rotation-x={-0.24} c="#8d95a0" />
      <Box s={[0.24, 0.16, 0.16]} at={[0, 0.98, 0.5]} c={y} />
      <Ball s={[0.15, 0.13, 0.07]} at={[0, 0.98, 0.58]} c="#fff6d8" glow={1} />
      <Cyl s={[0.045, 0.7, 0.045]} at={[0, 1.02, 0.44]} rotation-z={Math.PI / 2} c="#4b515c" />
      {[1, -1].map((x) => <group key={x}>
        <Cyl s={[0.06, 0.15, 0.06]} at={[x * 0.3, 1.02, 0.44]} rotation-z={Math.PI / 2} c="#15171b" />
        <Cyl s={[0.015, 0.2, 0.015]} at={[x * 0.24, 1.12, 0.46]} rotation-z={-x * 0.35} c="#8d95a0" />
        <Ball s={[0.13, 0.09, 0.03]} at={[x * 0.28, 1.22, 0.46]} c="#aebccb" />
        <Ball s={[0.06, 0.05, 0.04]} at={[x * 0.17, 0.72, 0.57]} c="#ff9f2e" glow={0.8} />
      </group>)}
      {/* The box for the food, over the back wheel, with a lamp under it */}
      <Box s={[0.44, 0.38, 0.4]} at={[0, 0.94, -1.12]} c="#c83313" />
      <Box s={[0.46, 0.05, 0.42]} at={[0, 1.14, -1.12]} c="#f6f4ee" />
      <Box s={[0.4, 0.05, 0.5]} at={[0, 0.72, -1.05]} c={dark} />
      <Box s={[0.26, 0.07, 0.04]} at={[0, 0.56, -0.91]} c="#ff3b30" glow={0.9} />
    </>
  )
}

/** How far forward each gun's muzzle is, for what goes on the end of it. */
const MUZZLE: Partial<Record<ItemId, number>> = { gelLongshot: 1.24, gelFrost: 1.38, gelRepeater: 0.78, gelScatter: 0.8, gelComet: 0.72, gelPistol: 0.5, gelViper: 0.52 }
/** How long a melee swing takes, wind-up to recovery. */
const SWING_MS = 420
/**
 * Where the laser module clamps on: the right side of the body, just behind the barrel, in the gun's own space
 * (pistols are drawn smaller and further back). Wider barrels push it out a little.
 */
const SIDE = (x: number, scale = 1, back = 0): [number, number, number] => [x * scale, 0.115 * scale, 0.3 * scale + back]
const LASER_AT: Partial<Record<ItemId, [number, number, number]>> = { gelPistol: SIDE(0.082, 0.68, -0.06), gelViper: SIDE(0.082, 0.72, -0.05), gelScatter: SIDE(0.112), gelComet: SIDE(0.152) }
/** Origin is the grip, +y is up and +z is forward. `kit` adds a laser or a suppressor to a gun, see KIT. */
export function HeldItem({ item, kit = 0, plate = 0, beam = true, kite = '', up = false }: { item: ItemId; kit?: number; plate?: number; beam?: boolean; /** What its kite is made from, see kiteSeed. */ kite?: string; /** The kite is in the air, so only its spool is in the hand. */ up?: boolean }) {
  const gun = isBlaster(item)
  const laser = gun && (kit & KIT.laser) !== 0
  const quiet = gun && (kit & KIT.suppressor) !== 0
  const tip = MUZZLE[item] ?? 0.67
  const at = LASER_AT[item] ?? SIDE(0.082)
  return (
    <>
      <Bake k={`${item}:${gun ? kit : item === RUAI_PLATE ? plate : 0}`}>
        {item === RUAI_PLATE ? <RuaiPlate plate={plate} /> : <Thing item={item} />}
        {quiet && <><Cyl s={[0.085, 0.3, 0.085]} at={[0, 0.14, tip + 0.13]} rotation-x={Math.PI / 2} c="#1b1f26" />{[0.03, 0.25].map((z) => <Cyl key={z} s={[0.09, 0.02, 0.09]} at={[0, 0.14, tip + z]} rotation-x={Math.PI / 2} c="#3a414d" />)}</>}
        {laser && <><Box s={[at[0] - 0.05, 0.035, 0.07]} at={[(at[0] + 0.05) / 2 - 0.025, at[1], at[2]]} c="#3a414d" /><Box s={[0.05, 0.05, 0.15]} at={at} c="#2b313b" /><Box s={[0.055, 0.012, 0.11]} at={[at[0], at[1] + 0.03, at[2]]} c="#59636f" /><Box s={[0.006, 0.014, 0.09]} at={[at[0] + 0.026, at[1] - 0.004, at[2]]} c="#ff3b3b" glow={1} /><Cyl s={[0.034, 0.02, 0.034]} at={[at[0], at[1], at[2] + 0.083]} rotation-x={Math.PI / 2} c="#ff2d2d" glow={1} /></>}
      </Bake>
      {item === KITE && !up && <HandKite seed={kite} />}
      {laser && beam && <LaserBeam at={at} />}
    </>
  )
}
/** The laser's red line: a bright core in a soft glow, fading out towards the far end. */
const beamFade = (() => {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 64
  const g = c.getContext('2d')!
  const r = g.createLinearGradient(0, 0, 0, 64)
  r.addColorStop(0, '#ffffff00')
  r.addColorStop(0.6, '#ffffff99')
  r.addColorStop(1, '#ffffff')
  g.fillStyle = r
  g.fillRect(0, 0, 4, 64)
  return new THREE.CanvasTexture(c)
})()
function LaserBeam({ at }: { at: [number, number, number] }) {
  const len = 20
  return (
    <group position={[at[0], at[1], at[2] + 0.09 + len / 2]} rotation-x={Math.PI / 2}>
      <mesh renderOrder={5}><cylinderGeometry args={[0.01, 0.01, len, 6, 1, true]} /><meshBasicMaterial color="#ff4040" alphaMap={beamFade} transparent opacity={1} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></mesh>
      <mesh renderOrder={5}><cylinderGeometry args={[0.035, 0.035, len, 8, 1, true]} /><meshBasicMaterial color="#ff2020" alphaMap={beamFade} transparent opacity={0.25} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} /></mesh>
    </group>
  )
}
const step = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
/** Soft grey puffs for an exhale. */
const PUFF_TEX = (() => {
  const n = 64
  const c = document.createElement('canvas'); c.width = c.height = n
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
  r.addColorStop(0, 'rgba(235,235,240,1)'); r.addColorStop(0.5, 'rgba(220,222,228,.55)'); r.addColorStop(1, 'rgba(210,212,220,0)')
  g.fillStyle = r; g.fillRect(0, 0, n, n)
  return new THREE.CanvasTexture(c)
})()
const puffMats = () => Array.from({ length: 8 }, () => new THREE.SpriteMaterial({ map: PUFF_TEX, transparent: true, depthWrite: false, opacity: 0 }))
/** Thingpui Dawr food in the hand: the dish it comes in, with the food on or in it. */
function Food({ kind, c, d }: { kind: FoodKind; c: string; d: string }) {
  switch (kind) {
    case 'cup': return <><Cyl s={[0.13, 0.15, 0.13]} at={[0, 0.07, 0]} c={d} /><Cyl s={[0.115, 0.01, 0.115]} at={[0, 0.145, 0]} c={c} /><Cyl s={[0.03, 0.08, 0.03]} at={[0.08, 0.08, 0]} rotation-z={Math.PI / 2} c={d} /></>
    case 'paper': return <><Cyl s={[0.1, 0.13, 0.1]} at={[0, 0.06, 0]} c={d} /><Cyl s={[0.112, 0.05, 0.112]} at={[0, 0.115, 0]} c={d} /><Cyl s={[0.106, 0.045, 0.106]} at={[0, 0.06, 0]} c="#c8442e" /><Cyl s={[0.1, 0.01, 0.1]} at={[0, 0.138, 0]} c={c} /></>
    case 'glass': return <><Cyl s={[0.11, 0.26, 0.11]} at={[0, 0.12, 0]} c={d} />{[0.04, 0.2].map((y) => <Cyl key={y} s={[0.115, 0.02, 0.115]} at={[0, y, 0]} c="#6b4426" />)}<Cyl s={[0.095, 0.01, 0.095]} at={[0, 0.25, 0]} c={c} /></>
    case 'bowl': return <><Cyl s={[0.24, 0.1, 0.24]} at={[0, 0.05, 0]} c={d} /><Ball s={[0.21, 0.07, 0.21]} at={[0, 0.1, 0]} c={c} /></>
    case 'plate': return <><Cyl s={[0.32, 0.025, 0.32]} at={[0, 0.02, 0]} c={d} /><Ball s={[0.22, 0.06, 0.18]} at={[0, 0.05, 0]} c={c} /></>
    case 'smoke': return <><Cyl s={[0.018, 0.16, 0.018]} at={[0, 0.08, 0]} rotation-z={Math.PI / 2} c={c} /><Cyl s={[0.02, 0.02, 0.02]} at={[0.085, 0.08, 0]} rotation-z={Math.PI / 2} c={d} glow={1} /></>
    case 'chew': return <><Ball s={[0.09, 0.07, 0.09]} at={[0, 0.04, 0]} c={d} /><Ball s={[0.04, 0.03, 0.04]} at={[0, 0.08, 0]} c={c} /></>
    case 'cone': return <><Cone s={[0.115, 0.24, 0.115]} at={[0, 0.1, 0]} rotation-x={Math.PI} c={d} /><Cyl s={[0.125, 0.03, 0.125]} at={[0, 0.215, 0]} c="#c9f07a" /><Ball s={[0.14, 0.13, 0.14]} at={[0, 0.27, 0]} c={c} /><Ball s={[0.115, 0.11, 0.115]} at={[0.01, 0.35, 0]} c="#ffb3c9" /></>
    case 'roast': return <><Cyl s={[0.34, 0.025, 0.34]} at={[0, 0.02, 0]} c={d} /><Ball s={[0.22, 0.15, 0.17]} at={[0, 0.1, 0]} c={c} />{[-1, 1].map((k) => <group key={k}><Ball s={[0.08, 0.07, 0.1]} at={[0.08, 0.09, k * 0.07]} c={c} /><Ball s={[0.03, 0.03, 0.03]} at={[0.14, 0.11, k * 0.06]} c="#f4efe0" /></group>)}<Ball s={[0.03, 0.03, 0.03]} at={[-0.06, 0.12, 0.05]} c="#3f8a2e" /></>
    case 'leg': return <><Ball s={[0.11, 0.1, 0.14]} at={[0, 0.09, 0]} c={c} /><Cyl s={[0.025, 0.11, 0.025]} at={[0, 0.09, -0.11]} rotation-x={Math.PI / 2} c={d} /><Ball s={[0.04, 0.04, 0.04]} at={[0, 0.09, -0.17]} c={d} /></>
    case 'fish': return <><Cyl s={[0.012, 0.44, 0.012]} at={[0, 0.13, 0]} c={d} /><Ball s={[0.055, 0.25, 0.11]} at={[0, 0.2, 0]} c={c} /><Cone s={[0.11, 0.08, 0.02]} at={[0, 0.07, 0]} rotation-y={Math.PI / 2} c="#8a4f1c" />{[0.16, 0.21].map((y) => <Box key={y} s={[0.06, 0.008, 0.07]} at={[0, y, 0]} rotation-x={0.5} c="#7a4216" />)}<Ball s={[0.062, 0.016, 0.016]} at={[0, 0.28, 0.02]} c="#2a1a10" /></>
    case 'skewer': return <><Cyl s={[0.012, 0.36, 0.012]} at={[0, 0.12, 0]} c={d} />{[0, 1, 2, 3].map((k) => <Box key={k} s={[0.055, 0.05, 0.055]} at={[0, 0.06 + k * 0.065, 0]} rotation-y={k * 0.7} c={k % 2 ? c : '#b5602a'} />)}</>
    case 'leaf': return <><Box s={[0.2, 0.09, 0.13]} at={[0, 0.05, 0]} c={d} /><Box s={[0.205, 0.02, 0.135]} at={[0, 0.05, 0]} c="#c9a46a" /><Box s={[0.12, 0.02, 0.08]} at={[0, 0.1, 0]} c={c} /></>
  }
}
/** Carried by its spool, with the kite over the shoulder. */
function HandKite({ seed }: { seed: string }) {
  const m = kiteModel(seed)
  return <mesh geometry={m.geometry} material={m.material} position={[0, 0.42, 0.02]} scale={0.42} rotation={[0, Math.PI, 0]} raycast={() => null} dispose={null} />
}
const TENT_ROLL = { tent: '#e0692e', tent2: '#2f7f86', tent4: '#d9a62e' }
function Thing({ item }: { item: ItemId }) {
  if (isFood(item)) return <Food {...FOODS[item]} />
  if (isFlower(item)) return <Flower item={item} />
  switch (item) {
    case 'glowstick': return <Cyl s={[0.06, 0.6, 0.06]} at={[0, 0.25, 0]} c="#5ff0b0" glow={1} />
    case 'snowball': return <Ball s={[0.2, 0.2, 0.2]} at={[0, 0.06, 0]} c="#f4fbff" glow={0.4} />
    case 'cocoa': return <><Cyl s={[0.15, 0.2, 0.15]} at={[0, 0.06, 0]} c="#d4202e" /><Cyl s={[0.13, 0.02, 0.13]} at={[0, 0.17, 0]} c="#5b3622" /><Ball s={[0.07, 0.05, 0.07]} at={[0.02, 0.19, 0]} c="#ffffff" /></>
    case 'sparkler': return <><Cyl s={[0.02, 0.5, 0.02]} at={[0, 0.22, 0]} c="#9aa6b2" /><Live><Spark /></Live></>
    case 'foamHand': return <><Box s={[0.34, 0.36, 0.14]} at={[0, 0.2, 0]} c="#ffb84d" glow={0.25} /><Box s={[0.1, 0.34, 0.12]} at={[0.06, 0.52, 0]} c="#ffb84d" glow={0.25} /></>
    case 'candyCane': return <>{[0, 1, 2, 3, 4].map((i) => <Cyl key={i} s={[0.07, 0.11, 0.07]} at={[0, i * 0.11, 0]} c={i % 2 ? '#f2f5f7' : '#e5383b'} glow={0.2} />)}<Box s={[0.2, 0.07, 0.07]} at={[0.07, 0.52, 0]} c="#e5383b" glow={0.2} /></>
    case 'gift': return <><Box s={[0.3, 0.26, 0.3]} at={[0, 0.16, 0]} c="#2fb58a" /><Box s={[0.07, 0.28, 0.32]} at={[0, 0.16, 0]} c="#ffd166" /><Box s={[0.32, 0.28, 0.07]} at={[0, 0.16, 0]} c="#ffd166" /></>
    case 'guitar': return <Guitar c="#e5383b" />
    case 'tent': case 'tent2': case 'tent4': return <><Cyl s={[0.2, 0.56, 0.2]} at={[0, 0.02, 0]} rotation-x={Math.PI / 2} c={TENT_ROLL[item]} />{[-0.17, 0.17].map((z) => <Cyl key={z} s={[0.215, 0.04, 0.215]} at={[0, 0.02, z]} rotation-x={Math.PI / 2} c="#2f3a46" />)}<Cyl s={[0.13, 0.575, 0.13]} at={[0, 0.02, 0]} rotation-x={Math.PI / 2} c="#f6d9a8" /></>
    case 'fireStarter': return <><Box s={[0.16, 0.24, 0.09]} at={[0, 0.1, 0]} c="#c83313" /><Box s={[0.165, 0.08, 0.095]} at={[0, 0.13, 0]} c="#ffd166" />{[-0.045, 0, 0.045].map((x) => <group key={x}><Cyl s={[0.014, 0.14, 0.014]} at={[x, 0.27, 0]} c="#e2c08a" /><Ball s={[0.03, 0.04, 0.03]} at={[x, 0.35, 0]} c="#ff7a2a" glow={0.6} /></group>)}</>
    case 'rod': return <RodBody c="#d1ab5e" grip="#8a5f3c" ring="#7d5a2c" />
    case 'rod2': return <RodBody c="#2f7f96" grip="#22262e" ring="#c9d2da" reel="#c9d2da" />
    case 'rod3': return <RodBody c="#23262e" grip="#7a2320" ring="#f2c14e" reel="#f2c14e" />
    case 'scoopNet': return <ScoopNet />
    case 'bucket': return <group position-y={-0.3}><Cyl s={[0.3, 0.28, 0.3]} at={[0, 0.1, 0]} c="#3f82b8" />{[-0.02, 0.23].map((y) => <Cyl key={y} s={[0.315, 0.03, 0.315]} at={[0, y, 0]} c="#e8edf2" />)}<Cyl s={[0.27, 0.02, 0.27]} at={[0, 0.24, 0]} c="#1f5f6e" />{[-0.14, 0.14].map((x) => <Box key={x} s={[0.015, 0.2, 0.015]} at={[x * 0.7, 0.32, 0]} rotation-z={x * 4.6} c="#9aa6b2" />)}<Cyl s={[0.03, 0.13, 0.03]} at={[0, 0.4, 0]} rotation-z={Math.PI / 2} c="#d9c08a" /></group>
    case 'bigBucket': return <group position-y={-0.42} scale={1.35}><Cyl s={[0.3, 0.28, 0.3]} at={[0, 0.1, 0]} c="#3a8f6a" />{[-0.02, 0.23].map((y) => <Cyl key={y} s={[0.315, 0.03, 0.315]} at={[0, y, 0]} c="#e8edf2" />)}<Cyl s={[0.27, 0.02, 0.27]} at={[0, 0.24, 0]} c="#1f5f6e" />{[-0.14, 0.14].map((x) => <Box key={x} s={[0.015, 0.2, 0.015]} at={[x * 0.7, 0.32, 0]} rotation-z={x * 4.6} c="#9aa6b2" />)}<Cyl s={[0.03, 0.13, 0.03]} at={[0, 0.4, 0]} rotation-z={Math.PI / 2} c="#d9c08a" /></group>
    case 'lifeJacket': return <group scale={0.8} position={[0, -0.85, 0.06]}><LifeVest /></group>
    case 'kayak': return <KayakBag c="#e5533b" d="#ffd166" />
    case 'snorkel': return <group position={[0, 0.02, 0.05]}><DiveMask /><Tube /></group>
    case 'divingGear': return <group scale={0.7} position={[0, -0.72, 0.2]}><TankPack /></group>
    case 'gasTank': return <group scale={0.8}><Cyl s={[0.17, 0.4, 0.17]} at={[0, -0.12, 0]} c="#f2b632" /><Ball s={[0.17, 0.13, 0.17]} at={[0, 0.08, 0]} c="#f2b632" /><Cyl s={[0.178, 0.03, 0.178]} at={[0, -0.02, 0]} c="#1d2330" /><Cyl s={[0.05, 0.09, 0.05]} at={[0, 0.17, 0]} c="#9aa6b2" /></group>
    case 'kayak2': return <KayakBag c="#2fa08a" d="#f4efe0" />
    case 'floaty': return <FloatyBag c="#ff6f91" d="#fff3f6" />
    case 'floaty2': return <FloatyBag c="#28b5c4" d="#eafcff" wide={1.5} />
    case 'floaty4': return <FloatyBag c="#ffb347" d="#fff7e6" wide={2} />
    case 'rawChicken': return <Food kind="roast" c="#f0b9a4" d="#dfe7ee" />
    case 'kettle': return <group position-y={-0.2}><Cyl s={[0.24, 0.13, 0.24]} at={[0, 0.07, 0]} c="#2f7f86" /><Ball s={[0.24, 0.12, 0.24]} at={[0, 0.135, 0]} c="#2f7f86" /><Ball s={[0.045, 0.045, 0.045]} at={[0, 0.205, 0]} c="#2f3a46" /><Cyl s={[0.04, 0.16, 0.04]} at={[0, 0.13, 0.15]} rotation-x={0.8} c="#2f7f86" /><Cyl s={[0.025, 0.2, 0.025]} at={[0, 0.29, 0]} rotation-x={Math.PI / 2} c="#2f3a46" />{[-0.095, 0.095].map((z) => <Cyl key={z} s={[0.014, 0.13, 0.014]} at={[0, 0.23, z]} c="#9aa6b2" />)}</group>
    case 'teaLeaves': return <><Box s={[0.15, 0.2, 0.08]} at={[0, 0.09, 0]} c="#3f7a3a" /><Box s={[0.154, 0.07, 0.084]} at={[0, 0.09, 0]} c="#f4e3b4" /><Box s={[0.13, 0.03, 0.03]} at={[0, 0.2, 0]} c="#2c5a2a" /><Ball s={[0.05, 0.03, 0.01]} at={[0, 0.09, 0.043]} c="#3f8a2e" /></>
    case 'mug': return <Food kind="cup" c="#1f565b" d="#2f7f86" />
    case 'paperCup': return <Food kind="paper" c="#cfc8b8" d="#f4efe4" />
    case 'coffeeTable': return <group position-y={-0.1}><Box s={[0.06, 0.34, 0.6]} at={[0, 0.06, 0]} c="#b98a55" /><Box s={[0.05, 0.34, 0.56]} at={[0.055, 0.06, 0]} c="#a87a48" />{[-0.2, 0.2].map((z) => <Box key={z} s={[0.12, 0.03, 0.04]} at={[0.025, 0.15, z]} c="#5a3a22" />)}<Box s={[0.03, 0.03, 0.18]} at={[0.02, 0.25, 0]} c="#2f3a46" /></group>
    case 'grinder': return <group position-y={-0.06}><Box s={[0.15, 0.14, 0.15]} at={[0, 0.06, 0]} c="#8a5a34" /><Ball s={[0.14, 0.12, 0.14]} at={[0, 0.14, 0]} c="#c9a24a" /><Cyl s={[0.014, 0.08, 0.014]} at={[0, 0.22, 0]} c="#c9d2da" /><Cyl s={[0.014, 0.13, 0.014]} at={[0, 0.255, 0.06]} rotation-x={Math.PI / 2} c="#c9d2da" /><Ball s={[0.04, 0.05, 0.04]} at={[0, 0.28, 0.12]} c="#5a3520" /></group>
    case 'pourOver': return <group position-y={-0.08}><Ball s={[0.16, 0.14, 0.16]} at={[0, 0.06, 0]} c="#cfe6ee" /><Cyl s={[0.08, 0.06, 0.08]} at={[0, 0.14, 0]} c="#c9a24a" /><Cone s={[0.17, 0.14, 0.17]} at={[0, 0.22, 0]} rotation-x={Math.PI} c="#f4efe4" /><Cyl s={[0.14, 0.01, 0.14]} at={[0, 0.287, 0]} c="#5a3520" /></group>
    case 'frenchPress': return <group position-y={-0.08}><Cyl s={[0.13, 0.15, 0.13]} at={[0, 0.08, 0]} c="#4a2a18" /><Cyl s={[0.13, 0.05, 0.13]} at={[0, 0.17, 0]} c="#cfe6ee" />{[0.01, 0.2].map((y) => <Cyl key={y} s={[0.142, 0.025, 0.142]} at={[0, y, 0]} c="#c9d2da" />)}<Cyl s={[0.014, 0.08, 0.014]} at={[0, 0.25, 0]} c="#c9d2da" /><Ball s={[0.04, 0.04, 0.04]} at={[0, 0.29, 0]} c="#2f3a46" /><Box s={[0.02, 0.13, 0.03]} at={[0, 0.1, -0.11]} c="#2f3a46" /></group>
    case 'mokaPot': return <group position-y={-0.08}><Cone s={[0.17, 0.2, 0.17]} at={[0, 0.08, 0]} c="#aab4be" /><Cone s={[0.17, 0.2, 0.17]} at={[0, 0.16, 0]} rotation-x={Math.PI} c="#c9d2da" /><Cyl s={[0.1, 0.02, 0.1]} at={[0, 0.12, 0]} c="#7f8b96" /><Ball s={[0.035, 0.035, 0.035]} at={[0, 0.275, 0]} c="#2f3a46" /><Box s={[0.02, 0.11, 0.025]} at={[0, 0.19, -0.12]} c="#2f3a46" /></group>
    case 'coffeeBeans': return <><Box s={[0.15, 0.21, 0.09]} at={[0, 0.09, 0]} c="#8a5a34" /><Box s={[0.13, 0.04, 0.04]} at={[0, 0.21, 0]} c="#6b4024" /><Box s={[0.1, 0.09, 0.094]} at={[0, 0.09, 0]} c="#f4e3b4" /><Ball s={[0.055, 0.035, 0.01]} at={[0, 0.09, 0.048]} c="#4a2a18" /></>
    case 'zupui5': case 'zupui10': return <group position-y={-0.26} scale={item === 'zupui5' ? 0.8 : 1}><Ball s={[0.36, 0.34, 0.36]} at={[0, 0.14, 0]} c="#8f4d2e" /><Cyl s={[0.2, 0.12, 0.2]} at={[0, 0.31, 0]} c="#8f4d2e" /><Cyl s={[0.24, 0.03, 0.24]} at={[0, 0.37, 0]} c="#6b3520" /><Cyl s={[0.2, 0.01, 0.2]} at={[0, 0.39, 0]} c="#efe6c8" /><Cyl s={[0.355, 0.02, 0.355]} at={[0, 0.17, 0]} c="#dca468" /></group>
    case 'campChair': return <><Cyl s={[0.13, 0.62, 0.13]} at={[0, 0.04, 0]} rotation-x={Math.PI / 2} c="#2f6f86" />{[-0.05, 0.05].map((x) => <Cyl key={x} s={[0.025, 0.72, 0.025]} at={[x, 0.1, 0]} rotation-x={Math.PI / 2} c="#c9d2da" />)}<Cyl s={[0.14, 0.05, 0.14]} at={[0, 0.04, 0.12]} rotation-x={Math.PI / 2} c="#f3a45c" /></>
    case 'sleepingBag': return <><Cyl s={[0.24, 0.42, 0.24]} at={[0, 0.04, 0]} rotation-x={Math.PI / 2} c="#3f6d9a" /><Cyl s={[0.17, 0.43, 0.17]} at={[0, 0.04, 0]} rotation-x={Math.PI / 2} c="#f3a45c" />{[-0.12, 0.12].map((z) => <Cyl key={z} s={[0.25, 0.03, 0.25]} at={[0, 0.04, z]} rotation-x={Math.PI / 2} c="#22354a" />)}</>
    case 'fairyLights': return <><Cyl s={[0.2, 0.05, 0.2]} at={[0, 0.03, 0]} c="#2f5a3a" />{[0, 1, 2, 3, 4, 5].map((k) => <Ball key={k} s={[0.05, 0.05, 0.05]} at={[Math.cos(k * 1.05) * 0.11, 0.04 + (k % 2) * 0.05, Math.sin(k * 1.05) * 0.11]} c={k % 2 ? '#ffdf9a' : '#ffb84d'} glow={1.2} />)}</>
    case 'bunting': return <>{['#e5533b', '#f4d37c', '#2fb58a', '#5b8def'].map((c, k) => <Cone key={c} s={[0.12, 0.17, 0.02]} at={[0, 0.02, -0.18 + k * 0.12]} rotation={[Math.PI, Math.PI / 2, 0]} c={c} />)}<Cyl s={[0.015, 0.52, 0.015]} at={[0, 0.11, 0]} rotation-x={Math.PI / 2} c="#f2ead8" /></>
    case 'tentStar': return <>{[0, 1, 2, 3, 4].map((k) => <Cone key={k} s={[0.12, 0.2, 0.07]} at={[Math.sin(k * 1.2566) * 0.1, 0.12 + Math.cos(k * 1.2566) * 0.1, 0]} rotation-z={-k * 1.2566} c="#ffd166" glow={0.9} />)}<Ball s={[0.15, 0.15, 0.09]} at={[0, 0.12, 0]} c="#ffe9a8" glow={1} /></>
    case 'puanThrow': return <><Box s={[0.26, 0.1, 0.34]} at={[0, 0.04, 0]} c="#a8202e" />{[-0.1, 0, 0.1].map((z) => <Box key={z} s={[0.265, 0.105, 0.03]} at={[0, 0.04, z]} c={z ? '#1d1a20' : '#f4efe0'} />)}</>
    case 'doorRug': return <><Cyl s={[0.15, 0.5, 0.15]} at={[0, 0.04, 0]} rotation-x={Math.PI / 2} c="#b5533c" />{[-0.18, 0, 0.18].map((z) => <Cyl key={z} s={[0.155, 0.05, 0.155]} at={[0, 0.04, z]} rotation-x={Math.PI / 2} c="#f4d37c" />)}</>
    case 'flowerPots': return <><Cyl s={[0.17, 0.14, 0.17]} at={[0, 0.05, 0]} c="#c8693a" /><Cyl s={[0.19, 0.03, 0.19]} at={[0, 0.12, 0]} c="#b35a2f" />{[[0, 0.27, 0, '#ff6b9d'], [0.06, 0.22, 0.04, '#ffd166'], [-0.06, 0.23, -0.03, '#f2f5f7']].map(([x, y, z, c]) => <group key={c}><Cyl s={[0.014, 0.12, 0.014]} at={[x as number, (y as number) - 0.05, z as number]} c="#3f8a2e" /><Ball s={[0.08, 0.06, 0.08]} at={[x as number, y as number, z as number]} c={c as string} /></group>)}</>
    case 'lantern': return <group position-y={-0.36}>{/* Hangs from the hand by its handle */}
      <Cyl s={[0.2, 0.05, 0.2]} at={[0, 0.02, 0]} c="#2f3a46" /><Cyl s={[0.15, 0.17, 0.15]} at={[0, 0.13, 0]} c="#ffdf9a" glow={1.4} /><Cyl s={[0.2, 0.05, 0.2]} at={[0, 0.235, 0]} c="#c8442e" /><Cone s={[0.17, 0.07, 0.17]} at={[0, 0.29, 0]} c="#c8442e" />
      {[-0.085, 0.085].map((x) => <group key={x}><Cyl s={[0.014, 0.2, 0.014]} at={[x, 0.13, 0]} c="#2f3a46" /><Cyl s={[0.012, 0.16, 0.012]} at={[x * 0.55, 0.32, 0]} rotation-z={x * 6.5} c="#9aa6b2" /></group>)}
    </group>
    case 'sticks': return <>{[[0, 0, 0.1], [0.05, 0.04, -0.12], [-0.05, 0.03, 0.04], [0.01, 0.08, -0.05]].map(([x, y, r], k) => <Cyl key={k} s={[0.05, 0.62, 0.05]} at={[x, y, 0]} rotation={[Math.PI / 2, 0, r]} c={k % 2 ? '#7a5636' : '#5f412a'} />)}<Cyl s={[0.17, 0.04, 0.17]} at={[0, 0.04, 0]} rotation-x={Math.PI / 2} c="#d9b77a" /></>
    case 'bamboo': return <>{[[0, 0], [0.07, 0.03], [-0.06, 0.04], [0.01, 0.09]].map(([x, y], k) => <Cyl key={k} s={[0.06, 1.1, 0.06]} at={[x, y, 0.05]} rotation={[Math.PI / 2, 0, (k - 1.5) * 0.03]} c={k % 2 ? '#7f9f45' : '#a9a552'} />)}<Cyl s={[0.2, 0.05, 0.2]} at={[0, 0.04, 0.05]} rotation-x={Math.PI / 2} c="#4f7a30" /></>
    case 'leaves': return <>{[-0.5, -0.2, 0.1, 0.4].map((r, k) => <Ball key={k} s={[0.2, 0.03, 0.62]} at={[r * 0.12, 0.03 + k * 0.03, 0.14]} rotation-y={r} c={k % 2 ? '#3f8a35' : '#5fa53f'} />)}</>
    case 'vine': return <>{[0, 1, 2].map((k) => <mesh key={k} position={[0, 0.02 + k * 0.035, 0]} rotation-x={Math.PI / 2} scale={1 - k * 0.12}><torusGeometry args={[0.14, 0.022, 5, 14]} /><meshLambertMaterial color={k % 2 ? '#6a8f3c' : '#4f7a30'} /></mesh>)}</>
    case 'thleng': return <><Cyl s={[0.4, 0.03, 0.4]} at={[0, 0.03, 0.06]} c="#c9973f" /><Cyl s={[0.33, 0.03, 0.33]} at={[0, 0.038, 0.06]} c="#e9c877" /></>
    case 'kite': return <><Cyl s={[0.05, 0.22, 0.05]} at={[0, 0, 0]} rotation-z={Math.PI / 2} c="#8a5f3c" /><Cyl s={[0.12, 0.1, 0.12]} at={[0, 0, 0]} rotation-z={Math.PI / 2} c="#f4f2ec" />{[-0.055, 0.055].map((x) => <Cyl key={x} s={[0.15, 0.015, 0.15]} at={[x, 0, 0]} rotation-z={Math.PI / 2} c="#c83313" />)}</>
    case 'projector': return <group scale={0.7} position={[0, -0.12, 0.06]}><ProjectorBody /></group>
    case 'speaker': return <group scale={0.62} position={[0, -0.16, 0.06]}><SpeakerBody /></group>
    case 'proCamera': return <group position={[0.07, 0.05, 0.02]}>
      <Box s={[0.21, 0.13, 0.08]} c="#1d2330" /><Box s={[0.08, 0.05, 0.08]} at={[0, 0.08, 0]} c="#1d2330" /><Box s={[0.05, 0.14, 0.05]} at={[-0.085, -0.005, 0.045]} c="#0f141c" />
      <Cyl s={[0.02, 0.015, 0.02]} at={[-0.08, 0.072, 0.02]} c="#c83313" /><Box s={[0.13, 0.085, 0.01]} at={[0, -0.005, -0.042]} c="#2f5a7a" glow={0.3} />
      {[[0.1, 0.06, 0.06, '#0f141c'], [0.105, 0.16, 0.17, '#eef2f5'], [0.115, 0.015, 0.25, '#c83313'], [0.12, 0.13, 0.32, '#eef2f5'], [0.135, 0.07, 0.41, '#0f141c']].map(([d, l, z, c]) => <Cyl key={z} s={[d as number, l as number, d as number]} at={[0.01, 0, z as number]} rotation-x={Math.PI / 2} c={c as string} />)}
      <Cyl s={[0.115, 0.005, 0.115]} at={[0.01, 0, 0.446]} rotation-x={Math.PI / 2} c="#6fb7ff" glow={0.4} />
    </group>
    case 'gelBlaster': return <Blaster c="#2f6fed" trim="#ffb84d" tank="#5ff0b0" />
    case 'gelPistol': return <group scale={0.68} position-z={-0.06}><Blaster c="#c8742a" trim="#ffd166" tank="#ff9f43" /></group>
    case 'gelViper': return <group scale={0.72} position-z={-0.05}><Blaster c="#1d2330" trim="#ff5d5d" tank="#ffb3b3"><Box s={[0.07, 0.06, 0.1]} at={[0, 0.27, 0.12]} c="#2a2f3a" /><Box s={[0.05, 0.03, 0.02]} at={[0, 0.27, 0.18]} c="#ff3b3b" glow={1} /></Blaster></group>
    case 'gelLongshot': return <Blaster c="#6b7a88" trim="#f4fbff" tank="#9fdcff"><Cyl s={[0.06, 0.9, 0.06]} at={[0, 0.14, 0.78]} rotation-x={Math.PI / 2} c="#dfe7ee" /></Blaster>
    case 'gelFrost': return <Blaster c="#16324a" trim="#bfefff" tank="#5fc8ff"><Cyl s={[0.07, 1.05, 0.07]} at={[0, 0.14, 0.84]} rotation-x={Math.PI / 2} c="#bfefff" glow={0.2} /><Cyl s={[0.09, 0.4, 0.09]} at={[0, 0.3, 0.18]} rotation-x={Math.PI / 2} c="#0d1b2a" /><Cyl s={[0.1, 0.02, 0.1]} at={[0, 0.3, 0.39]} rotation-x={Math.PI / 2} c="#5fc8ff" glow={1} />{[1, -1].map((x) => <Cyl key={x} s={[0.02, 0.3, 0.02]} at={[x * 0.08, 0, 1.05]} rotation-z={x * 0.3} c="#16324a" />)}</Blaster>
    case 'gelRepeater': return <Blaster c="#26463a" trim="#f4f2ec" tank="#8a7bff"><Cyl s={[0.13, 0.22, 0.13]} at={[0, 0.14, 0.46]} rotation-x={Math.PI / 2} c="#f4f2ec" />{[0, 1, 2, 3, 4, 5].map((i) => <Cyl key={i} s={[0.03, 0.34, 0.03]} at={[Math.cos(i * 1.047) * 0.045, 0.14 + Math.sin(i * 1.047) * 0.045, 0.6]} rotation-x={Math.PI / 2} c={['#5ff0b0', '#4fd8e8', '#8a7bff'][i % 3]} glow={0.9} />)}</Blaster>
    case 'gelScatter': return <Blaster c="#eef6fb" trim="#7fb8ff" tank="#cfeeff">{[0.045, -0.045].map((x) => <Cyl key={x} s={[0.085, 0.42, 0.085]} at={[x, 0.145, 0.5]} rotation-x={Math.PI / 2} c="#9fdcff" glow={0.2} />)}<Cone s={[0.26, 0.16, 0.2]} at={[0, 0.145, 0.7]} rotation-x={-Math.PI / 2} c="#f4fbff" /></Blaster>
    case 'gelComet': return <Blaster c="#3a2620" trim="#f2bf2f" tank="#ff7a3d"><Cyl s={[0.24, 0.62, 0.24]} at={[0, 0.2, 0.4]} rotation-x={Math.PI / 2} c="#c83313" />{[0.16, 0.4, 0.68].map((z) => <Cyl key={z} s={[0.27, 0.04, 0.27]} at={[0, 0.2, z]} rotation-x={Math.PI / 2} c="#f2bf2f" />)}<Cyl s={[0.18, 0.02, 0.18]} at={[0, 0.2, 0.715]} rotation-x={Math.PI / 2} c="#ffcf7a" glow={1} /></Blaster>
    case 'knife': return <><Box s={[0.05, 0.14, 0.06]} at={[0, 0.02, 0]} c="#3a2a20" /><Box s={[0.12, 0.025, 0.06]} at={[0, 0.1, 0]} c="#ffd166" /><Box s={[0.035, 0.28, 0.05]} at={[0, 0.25, 0.01]} c="#dfe9f2" glow={0.15} /><Cone s={[0.04, 0.07, 0.05]} at={[0, 0.42, 0.01]} c="#dfe9f2" /></>
    case 'bat': return <><Cyl s={[0.05, 0.2, 0.05]} at={[0, 0, 0]} c="#5fc8ff" /><Cyl s={[0.07, 0.02, 0.07]} at={[0, -0.11, 0]} c="#16324a" /><Cyl s={[0.06, 0.35, 0.06]} at={[0, 0.27, 0]} c="#f4fbff" /><Cyl s={[0.11, 0.42, 0.11]} at={[0, 0.64, 0]} c="#f4fbff" glow={0.1} /><Cyl s={[0.115, 0.04, 0.115]} at={[0, 0.5, 0]} c="#9fdcff" /></>
    // Zopa Chem, the Mizo machete: cane-bound wooden grip, a straight spine, and a blade that widens to a broad, squared-off tip
    case 'zopaChem': return <>
      <Cyl s={[0.05, 0.28, 0.05]} at={[0, 0, 0]} c="#6b4426" />{[-0.09, 0.02, 0.1].map((y) => <Cyl key={y} s={[0.054, 0.025, 0.054]} at={[0, y, 0]} c="#d9b77a" />)}
      <Cyl s={[0.058, 0.05, 0.058]} at={[0, 0.16, 0]} c="#9aa6b2" />
      {[[0.045, 0.3], [0.06, 0.48], [0.078, 0.64], [0.095, 0.78]].map(([w, y]) => <Box key={y} s={[w, 0.19, 0.014]} at={[-0.022 + w / 2, y, 0]} c="#cfd8e0" glow={0.12} />)}
      <Box s={[0.012, 0.74, 0.02]} at={[-0.022, 0.53, 0]} c="#5d6772" />
      {[[0.045, 0.3], [0.06, 0.48], [0.078, 0.64], [0.095, 0.78]].map(([w, y]) => <Box key={y} s={[0.008, 0.19, 0.016]} at={[-0.022 + w, y, 0]} c="#ffffff" glow={0.4} />)}
      <Box s={[0.1, 0.05, 0.014]} at={[0.026, 0.88, 0]} rotation-z={-0.35} c="#cfd8e0" glow={0.12} />
    </>
    case 'sword': return <><Cyl s={[0.045, 0.2, 0.045]} at={[0, 0, 0]} c="#16324a" /><Ball s={[0.07, 0.07, 0.07]} at={[0, -0.12, 0]} c="#5fc8ff" glow={0.8} /><Box s={[0.26, 0.04, 0.06]} at={[0, 0.11, 0]} c="#f2bf2f" /><Box s={[0.07, 0.8, 0.02]} at={[0, 0.53, 0]} c="#dff6ff" glow={0.35} /><Cone s={[0.07, 0.12, 0.02]} at={[0, 0.99, 0]} c="#dff6ff" glow={0.35} /><Box s={[0.012, 0.7, 0.025]} at={[0, 0.5, 0]} c="#5fc8ff" glow={1} /></>
    case 'firework': return <><Cyl s={[0.09, 0.42, 0.09]} at={[0, 0.2, 0]} c="#e63e6d" />{[0.1, 0.28].map((y) => <Cyl key={y} s={[0.095, 0.03, 0.095]} at={[0, y, 0]} c="#ffd166" />)}<Cone s={[0.11, 0.18, 0.11]} at={[0, 0.5, 0]} c="#ffd166" /><Cyl s={[0.008, 0.16, 0.008]} at={[0, -0.06, 0]} c="#c9a46a" /></>
    case 'fountain': return <><Cone s={[0.13, 0.36, 0.13]} at={[0, 0.16, 0]} c="#2fb58a" />{[0.06, 0.18].map((y) => <Cyl key={y} s={[0.115 - y * 0.25, 0.025, 0.115 - y * 0.25]} at={[0, y, 0]} c="#ffd166" />)}<Cyl s={[0.05, 0.04, 0.05]} at={[0, 0.34, 0]} c="#ffd166" /><Cyl s={[0.008, 0.1, 0.008]} at={[0, 0.4, 0]} c="#c9a46a" /></>
    case 'bomb': return <><Ball s={[0.15, 0.15, 0.15]} at={[0, 0.13, 0]} c="#273347" /><Cyl s={[0.055, 0.05, 0.055]} at={[0, 0.29, 0]} c="#8a98ab" /><Cyl s={[0.01, 0.12, 0.01]} at={[0.02, 0.37, 0]} c="#c9a46a" /><Ball s={[0.025, 0.025, 0.025]} at={[0.03, 0.44, 0]} c="#ffb347" glow={1} /></>
    // Carried on edge, deck against the leg
    case 'skateboard': return <group rotation-z={Math.PI / 2} position={[0.02, 0.02, 0.05]}><group position-y={-0.12}><Vehicle item={item} /></group></group>
    // Wheeled along by its handlebar
    case 'scooter': return <group position={[0.14, -0.84, -0.32]} scale={0.84}><Vehicle item={item} /></group>
    // Pushed along at the side
    case 'bike': return <group position={[-0.32, -0.84, -0.3]}><Bike /></group>
    case 'hoverboard': return <group rotation-z={Math.PI / 2} position={[0.02, -0.08, 0.05]}><group position-y={-0.2}><Vehicle item={item} /></group></group>
    case 'skates': return <>{[1, -1].map((k) => <group key={k} position={[k * 0.06, -0.24, 0]}><Box s={[0.1, 0.16, 0.1]} at={[0, 0.12, -0.02]} c="#f4f2ec" /><Skate /></group>)}<Cyl s={[0.01, 0.2, 0.01]} at={[0, 0.02, 0]} c="#ff5dc8" /></>
    case 'balloon': return <><Cyl s={[0.008, 1.1, 0.008]} at={[0, 0.55, 0]} c="#f4f2ec" />{[1, -1].map((k) => <Ball key={k} s={[0.26, 0.26, 0.2]} at={[k * 0.09, 1.25, 0]} c="#ff3b6b" glow={0.2} />)}<Cone s={[0.36, 0.3, 0.2]} at={[0, 1.08, 0]} rotation-z={Math.PI} c="#ff3b6b" glow={0.2} /></>
    case 'plush': return <group position={[0, 0.08, 0.08]}><Ball s={[0.22, 0.26, 0.18]} c="#b98e62" /><Ball s={[0.2, 0.19, 0.18]} at={[0, 0.2, 0]} c="#b98e62" />{[1, -1].map((k) => <Ball key={k} s={[0.07, 0.07, 0.04]} at={[k * 0.08, 0.29, 0]} c="#8a6a4a" />)}<Ball s={[0.08, 0.06, 0.05]} at={[0, 0.18, 0.09]} c="#e8d9bd" /><Box s={[0.14, 0.04, 0.02]} at={[0, 0.1, 0.09]} c="#e5383b" /></group>
    case 'cottonCandy': return <><Cyl s={[0.015, 0.4, 0.015]} at={[0, 0.15, 0]} c="#f4f2ec" /><Ball s={[0.28, 0.32, 0.28]} at={[0, 0.42, 0]} c="#ff9fd6" glow={0.15} /><Ball s={[0.18, 0.2, 0.18]} at={[0.08, 0.5, 0.04]} c="#bfe6ff" glow={0.15} /></>
    case 'popcorn': return <><Cyl s={[0.16, 0.24, 0.16]} at={[0, 0.1, 0]} c="#f4f2ec" />{[0, 1, 2, 3].map((i) => <Box key={i} s={[0.03, 0.245, 0.165]} at={[0, 0.1, 0]} rotation-y={(i * Math.PI) / 4} c="#e5383b" />)}{[0, 1, 2, 3, 4, 5].map((i) => <Ball key={i} s={[0.06, 0.06, 0.06]} at={[Math.sin(i * 2.4) * 0.05, 0.25 + (i % 2) * 0.03, Math.cos(i * 2.4) * 0.05]} c="#ffe9a8" />)}</>
    case 'pinwheel': return <><Cyl s={[0.015, 0.5, 0.015]} at={[0, 0.2, 0]} c="#2c6fa8" />{['#ff5d8f', '#ffd166', '#5fd3ff', '#5ff0b0'].map((c, i) => <Box key={c} s={[0.13, 0.13, 0.01]} at={[Math.cos((i * Math.PI) / 2) * 0.07, 0.47 + Math.sin((i * Math.PI) / 2) * 0.07, 0.03]} rotation-z={(i * Math.PI) / 2 + 0.78} c={c} />)}</>
  }
}
function Blaster({ c, trim, tank, children }: { c: string; trim: string; tank: string; children?: React.ReactNode }) {
  return (
    <>
      <Box s={[0.07, 0.2, 0.09]} at={[0, -0.02, 0]} rotation-x={0.25} c="#17202c" />
      <Box s={[0.11, 0.14, 0.46]} at={[0, 0.13, 0.16]} c={c} />
      <Box s={[0.115, 0.03, 0.3]} at={[0, 0.17, 0.18]} c={shade(c, 0.2)} />
      <Cyl s={[0.065, 0.3, 0.065]} at={[0, 0.14, 0.52]} rotation-x={Math.PI / 2} c={trim} />
      <Box s={[0.07, 0.15, 0.08]} at={[0, 0.02, 0.32]} c="#17202c" />
      <Ball s={[0.18, 0.18, 0.18]} at={[0, 0.27, 0.08]} c={tank} glow={0.6} />
      <Box s={[0.09, 0.1, 0.16]} at={[0, 0.12, -0.14]} c={trim} />
      {children}
    </>
  )
}
function Spark() {
  const g = useRef<THREE.Group>(null!)
  useFrame(() => {
    g.current.rotation.set(Math.random() * 6, Math.random() * 6, 0)
    g.current.scale.setScalar(0.7 + Math.random() * 0.8)
  })
  return <group ref={g} position={[0, 0.5, 0]}>{[[0.3, 0.02, 0.02], [0.02, 0.3, 0.02], [0.02, 0.02, 0.3]].map((s, i) => <Box key={i} s={s as [number, number, number]} c="#ffe9a8" glow={1} />)}</group>
}
export function Guitar({ c }: { c: string }) {
  return (
    <>
      <Box s={[0.34, 0.4, 0.09]} at={[0, 0, 0]} c={c} />
      <Box s={[0.24, 0.16, 0.09]} at={[0, 0.26, 0]} c={c} />
      <Box s={[0.07, 0.7, 0.05]} at={[0, 0.62, 0.02]} c="#4a2c1a" />
      <Box s={[0.12, 0.16, 0.05]} at={[0, 1.02, 0.02]} c="#17130f" />
    </>
  )
}
