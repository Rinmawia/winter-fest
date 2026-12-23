import { useFrame } from '@react-three/fiber'
import { hill, sizeOf, tallOf } from '@winter-fest/shared'
import { useRef } from 'react'
import * as THREE from 'three'
import { meowAt, munchAt, purrAt } from '../lib/audio.ts'
import { CATS, type CatState, FEED_MS, PAT_MS, catAt, catFun } from '../lib/cats.ts'
import { me, serverNow } from '../lib/runtime.ts'
import { cats } from '../lib/track.ts'
import { get, set } from '../lib/store.ts'
import type { Offer } from './Park.tsx'
import { Label } from './Players.tsx'
import { Ball, Box, Cyl, primOf } from './prims.tsx'
import { Jointed } from './jointed.tsx'

/** Where each cat is drawn now, for prompts. It eases after its route, so a cat put down walks back to it. */
export const catNow = CATS.map(() => ({ x: 0, z: 0, ry: 0, state: 'sit' as CatState, ready: false }))
cats.at = catNow

/** Walk up to a cat to see what it is up to, and pat it, feed it or take a selfie holding it. */
export function catsOffers(offer: Offer, x: number, z: number) {
  catNow.forEach((c, i) => {
    if (!c.ready || catFun[i].held) return
    offer(c.x, c.z, 2.2, `cat${i}`, `${CATS[i].name}, the ${CATS[i].breed} cat`, () => set({ modal: { k: 'cat', i } }), hill(c.x) + 1.1)
  })
  void x
  void z
}
/** Pat or feed a cat: it stops, faces you, and purrs or eats. */
export function patCat(i: number) {
  catFun[i].pat = performance.now()
  const c = catNow[i]
  purrAt(c.x, hill(c.x) + 0.3, c.z, PAT_MS / 1000, 0.32, CATS[i].voice)
}
export function feedCat(i: number) {
  catFun[i].fed = performance.now()
  const c = catNow[i]
  munchAt(c.x, hill(c.x) + 0.2, c.z, FEED_MS / 1000 - 1.5)
  setTimeout(() => meowAt(catNow[i].x, 0.4, catNow[i].z, CATS[i].voice, 0.22, 0.1), FEED_MS - 600)
}
/** Picks the cat up and opens the camera as a selfie. Putting the phone away puts the cat down. */
export function holdCat(i: number) {
  catFun.forEach((f, j) => { f.held = j === i })
  me.pose.cradle = true
  set({ modal: null, phone: 'camera' })
}

/** Smoother shapes than the blocking kit's, for animals you see up close. */
const SoftBall = primOf(new THREE.SphereGeometry(0.5, 22, 14))
/** A limb that narrows towards its lower end, one metre long from its top at the origin, downwards. */
const Limb = primOf(new THREE.CylinderGeometry(0.5, 0.38, 1, 12, 1).translate(0, -0.5, 0))
/** A pointed ear: a flat, four-sided pyramid. */
const Ear = primOf(new THREE.ConeGeometry(0.5, 1, 4, 1).rotateY(Math.PI / 4))

type V3 = [number, number, number]
type Coat = {
  body: string
  /** The head, where it is not the body's colour. */
  head?: string
  belly: string
  muzzle: string
  ears: string
  inner: string
  nose: string
  eyes: string
  /** Lower legs, front left, front right, back left, back right. */
  socks: string[]
  /** Each tail segment from the base, the last one repeating. */
  tail: string[]
  patches: { at: V3; s: V3; c: string; head?: boolean }[]
  /** Fluffy fur: wider everywhere, with a ruff and a bushy tail. */
  fluff: number
  /** A flat Persian face. */
  flat?: boolean
  whiskers: string
}
const TABBY = '#b85a1c'
/** Each cat's coat, from what they are. */
const COATS: Coat[] = [
  // Coco: calico, white with patches of orange and black
  {
    body: '#f7f2ea', belly: '#ffffff', muzzle: '#ffffff', ears: '#e08a3c', inner: '#f0b0b4', nose: '#e7909a', eyes: '#b7d65a', fluff: 1, whiskers: '#ffffff',
    socks: ['#ffffff', '#ffffff', '#e08a3c', '#ffffff'], tail: ['#2a2422', '#e08a3c', '#2a2422', '#2a2422', '#e08a3c', '#2a2422'],
    patches: [
      { at: [0.07, 0.31, -0.08], s: [0.13, 0.14, 0.2], c: '#e08a3c' }, { at: [-0.08, 0.29, 0.04], s: [0.1, 0.13, 0.17], c: '#2a2422' },
      { at: [0.02, 0.33, -0.17], s: [0.16, 0.1, 0.12], c: '#2a2422' },
      { at: [0.045, 0.075, 0.01], s: [0.085, 0.08, 0.1], c: '#e08a3c', head: true }, { at: [-0.05, 0.08, 0.0], s: [0.075, 0.075, 0.09], c: '#2a2422', head: true },
    ],
  },
  // Bawihtea: a fluffy Siberian-Persian, white with a black back, and a black mask split by a white blaze
  {
    body: '#f7f4ec', head: '#24201f', belly: '#ffffff', muzzle: '#ffffff', ears: '#24201f', inner: '#b98f8c', nose: '#e8a0aa', eyes: '#e2a23c', fluff: 1.18, flat: true, whiskers: '#ffffff',
    socks: ['#f7f4ec', '#f7f4ec', '#f7f4ec', '#f7f4ec'], tail: ['#24201f'],
    patches: [
      { at: [0, 0.31, -0.08], s: [0.21, 0.16, 0.3], c: '#24201f' }, { at: [0.05, 0.27, -0.13], s: [0.14, 0.17, 0.18], c: '#24201f' },
      // The blaze up between the eyes, and the white under each cheek
      { at: [0, 0.03, 0.036], s: [0.022, 0.095, 0.168], c: '#ffffff', head: true },
      ...[-1, 1].map((k) => ({ at: [k * 0.04, -0.013, 0.058] as V3, s: [0.078, 0.055, 0.096] as V3, c: '#ffffff', head: true })),
    ],
  },
  // Buanga: ginger tabby with a white chest and socks
  {
    body: '#e98c3a', belly: '#fff4e4', muzzle: '#fff4e4', ears: '#d0702a', inner: '#f2b0a0', nose: '#d77a70', eyes: '#9ccc48', fluff: 1, whiskers: '#ffffff',
    socks: ['#fff4e4', '#fff4e4', '#e98c3a', '#e98c3a'], tail: ['#e98c3a', TABBY],
    patches: [
      // Rings round the body, each a thin slice of the body a touch bigger than it, so they hug its shape
      ...[-0.13, -0.075, -0.02, 0.035].map((z) => {
        const k = Math.sqrt(1 - ((z + 0.03) / 0.22) ** 2) * 1.04
        return { at: [0, 0.265, z] as V3, s: [0.18 * k, 0.19 * k, 0.026] as V3, c: TABBY }
      }),
      ...[-0.02, 0.02].map((x) => ({ at: [x * 1.5, 0.11, 0.02] as V3, s: [0.015, 0.04, 0.05] as V3, c: TABBY, head: true })),
    ],
  },
  // Vana: black all over, glossy, with big golden eyes
  {
    body: '#1c1a20', belly: '#24222a', muzzle: '#2a2830', ears: '#1c1a20', inner: '#4a3a44', nose: '#3a2c34', eyes: '#f0d040', fluff: 1, whiskers: '#d8d8d8',
    socks: ['#1c1a20', '#1c1a20', '#1c1a20', '#1c1a20'], tail: ['#1c1a20'], patches: [],
  },
]

/** Where the joints are, from the hips (the body pivots there when the cat sits). */
const HIP: V3 = [0, 0.2, -0.13]
const SHOULDER: V3 = [0.06, 0.035, 0.26]
const NECK: V3 = [0, 0.17, 0.36]
const FRONT_LEN = 0.235
const TAIL = 9
const TAIL_SEG = 0.04
const toward = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const look = new THREE.Vector3()

type Pose = 'walk' | 'sit' | 'groom' | 'sleep' | 'held' | 'pat' | 'eat'
interface Rig {
  root: THREE.Group
  hips: THREE.Group
  neck: THREE.Group
  head: THREE.Group
  lids: THREE.Group
  ears: THREE.Group[]
  /** Front legs: shoulder, elbow. Back legs: hip, knee, hock. */
  front: { top: THREE.Group; low: THREE.Group }[]
  back: { top: THREE.Group; knee: THREE.Group; hock: THREE.Group }[]
  tail: THREE.Group[]
}

function Cat({ i }: { i: number }) {
  const coat = COATS[i]
  const kind = CATS[i]
  const f = coat.fluff
  const r = useRef<Partial<Rig> & { front: Rig['front']; back: Rig['back']; tail: THREE.Group[]; ears: THREE.Group[] }>({ front: [], back: [], tail: [], ears: [] })
  const bowl = useRef<THREE.Group>(null!)
  const hearts = useRef<THREE.Group>(null!)
  const tag = useRef<THREE.Group>(null!)
  const zzz = useRef<THREE.Group>(null!)
  const purr = useRef<THREE.Group>(null!)
  const st = useRef({
    t: Math.random() * 10, meowAt: performance.now() + 4000 + Math.random() * 9000, purrAt: 0, purring: 0,
    frozen: null as null | { x: number; z: number }, blink: performance.now() + 2000, twitch: performance.now() + 3000, headY: 0, headX: 0,
  })
  useFrame(({ camera }, raw) => {
    const rig = r.current as Rig
    if (!rig.root) return
    const dt = Math.min(raw, 0.05)
    const s = st.current
    const now = performance.now()
    const fun = catFun[i]
    const n = catNow[i]
    const plan = catAt(i, serverNow())
    const g = rig.root
    // Putting the phone away puts the cat down at your feet
    if (fun.held && get().phone !== 'camera') {
      fun.held = false
      me.pose.cradle = false
      n.x = me.pos.x + Math.sin(me.ry) * 0.6
      n.z = me.pos.z + Math.cos(me.ry) * 0.6
    }
    const patted = now - fun.pat < PAT_MS
    const eating = now - fun.fed < FEED_MS
    let pose: Pose = plan.state === 'walk' ? 'walk' : plan.state === 'sleep' ? 'sleep' : plan.state === 'groom' ? 'groom' : 'sit'
    let speed = 0
    if (fun.held) pose = 'held'
    else if (patted || eating) {
      // Stays put for you, facing you
      s.frozen ??= { x: n.x, z: n.z }
      n.x = s.frozen.x
      n.z = s.frozen.z
      n.ry = toward(n.ry, Math.atan2(me.pos.x - n.x, me.pos.z - n.z), 1 - Math.exp(-6 * dt))
      pose = patted ? 'pat' : 'eat'
    } else {
      s.frozen = null
      if (!n.ready) { n.x = plan.x; n.z = plan.z; n.ry = plan.ry; n.ready = true }
      const d = Math.hypot(plan.x - n.x, plan.z - n.z)
      if (d > 0.12) {
        // Behind its route, after a cuddle or a meal: trots back to it
        const v = Math.max(kind.speed * 2.2, 1.1)
        const k = Math.min(1, (v * dt) / d)
        n.ry = toward(n.ry, Math.atan2(plan.x - n.x, plan.z - n.z), 1 - Math.exp(-8 * dt))
        n.x += (plan.x - n.x) * k
        n.z += (plan.z - n.z) * k
        pose = 'walk'
        speed = v
      } else {
        n.x = plan.x
        n.z = plan.z
        n.ry = toward(n.ry, plan.ry, 1 - Math.exp(-6 * dt))
        speed = plan.state === 'walk' ? kind.speed : 0
      }
    }
    n.state = pose === 'walk' || pose === 'sleep' || pose === 'groom' ? pose : 'sit'
    const size = kind.size
    if (pose === 'held') {
      // Held up against your chest, looking out the same way you do
      const k = sizeOf(tallOf(get().players[get().myId]?.look))
      const c = Math.cos(me.ry)
      const sn = Math.sin(me.ry)
      g.position.set(me.pos.x + sn * 0.28 * k - c * 0.04, me.pos.y + 0.98 * k - 0.2 * size, me.pos.z + c * 0.28 * k + sn * 0.04)
      g.rotation.set(0, me.ry, 0)
      n.x = g.position.x
      n.z = g.position.z
    } else {
      g.position.set(n.x, hill(n.x), n.z)
      g.rotation.set(0, n.ry, 0)
    }
    s.t += dt * (pose === 'walk' ? 4 + speed * 9 : 2)
    const t = s.t

    // Every joint starts from standing, then each pose bends it
    const hips = rig.hips
    hips.position.set(HIP[0], HIP[1], HIP[2])
    hips.rotation.set(0, 0, 0)
    hips.scale.set(1, 1, 1)
    let pitch = 0
    let headX = 0
    let headY = 0
    let headZ = 0
    let neckX = 0
    let eyes = 1
    const fl = [0, 0]
    const fe = [0, 0]
    const fs = [1, 1]
    const bt = [0, 0]
    const bk = [0, 0]
    const bh = [0, 0]
    let tailUp = 0.25
    let tailCurl = -0.08
    let tailTip = 0.25
    let tailSway = Math.sin(t * 0.8) * 0.15
    /** Whether it looks round at you (or the camera) when it can. */
    let watch = false
    if (pose === 'walk') {
      // A diagonal gait: each front leg moves with the opposite back one
      const amp = clamp(0.35 + speed * 0.25, 0.35, 0.6)
      for (let j = 0; j < 2; j++) {
        const ph = t + (j ? Math.PI : 0)
        fl[j] = Math.sin(ph) * amp
        fe[j] = Math.max(0, Math.cos(ph)) * 0.9 * amp
        const bp = ph + Math.PI
        bt[j] = Math.sin(bp) * amp * 0.9
        bk[j] = Math.max(0, Math.cos(bp)) * 0.5 * amp
        bh[j] = -Math.max(0, Math.cos(bp)) * 0.9 * amp
      }
      hips.position.y += Math.abs(Math.sin(t)) * 0.008
      headX = Math.sin(t * 2) * 0.03
      // Tail held high with the tip curled over, swaying as it goes
      tailUp = 1.15
      tailCurl = -0.14
      tailTip = 0.55
      tailSway = Math.sin(t * 0.5) * 0.12
    } else if (pose === 'sit' || pose === 'groom' || pose === 'pat') {
      // Down on its haunches, front legs straight under the chest, tail wrapped round the feet
      pitch = -0.72
      hips.position.y = 0.1
      hips.position.z = -0.11
      for (let j = 0; j < 2; j++) {
        bt[j] = -0.85
        bk[j] = 2.6
        bh[j] = -2.6
        fl[j] = -pitch
      }
      neckX = 0.35
      tailUp = -0.55
      tailCurl = 0.02
      tailTip = 0
      tailSway = 0.5 + Math.sin(t * 0.6) * 0.06
      watch = true
      if (pose === 'groom') {
        // Licks a raised front paw, head bobbing down to it
        fl[0] = -pitch - 1.35
        fe[0] = 1.9
        headX = 0.6 + Math.sin(t * 7) * 0.12
        headY = 0.3
        eyes = 0.3
        watch = false
      } else if (pose === 'pat') {
        // Head up into your hand, eyes shut, tail swishing happily
        headX = -0.3
        headZ = Math.sin(t * 3) * 0.15
        eyes = 0.1
        tailSway = Math.sin(t * 4) * 0.5
        watch = false
      }
    } else if (pose === 'eat') {
      // Crouched low over the bowl, head down in it
      hips.position.y = 0.13
      pitch = 0.32
      for (let j = 0; j < 2; j++) {
        fl[j] = -0.55
        fe[j] = 0.9
        bt[j] = -0.75
        bk[j] = 1.3
        bh[j] = -0.85
      }
      neckX = 0.85
      headX = 0.55 + Math.sin(t * 6) * 0.08
      tailUp = 0.1
      tailSway = Math.sin(t * 1.5) * 0.3
    } else if (pose === 'sleep') {
      // Curled up in a loaf, paws tucked away, chin down, tail round the side, breathing slowly
      const br = 1 + Math.sin(t * 1.3) * 0.025
      hips.position.y = 0.075
      hips.scale.set(br, br, 0.9)
      for (let j = 0; j < 2; j++) {
        fl[j] = -1.5
        fe[j] = 2.7
        fs[j] = 0.35
        bt[j] = -1.4
        bk[j] = 2.4
        bh[j] = -2
      }
      neckX = 0.55
      headX = 0.25
      headY = 0.6
      headZ = 0.25
      eyes = 0.06
      tailUp = -0.15
      tailCurl = 0
      tailTip = 0
      tailSway = 0.32
    } else if (pose === 'held') {
      // Held upright against your chest, back legs hanging, front paws resting on your arm
      pitch = -1.25
      hips.position.z = 0
      for (let j = 0; j < 2; j++) {
        fl[j] = 0.2
        fe[j] = 1.1
        bt[j] = 1.25
        bk[j] = -0.2
      }
      neckX = 0.9
      tailUp = -1.3
      tailCurl = 0.05
      tailTip = 0.1
      tailSway = Math.sin(t * 0.9) * 0.2
      watch = true
    }
    hips.rotation.x = pitch
    // Front legs stretch a touch so their paws still reach the ground when it sits up
    if (pose === 'sit' || pose === 'groom' || pose === 'pat') {
      const sy = hips.position.y + SHOULDER[1] * Math.cos(pitch) - SHOULDER[2] * Math.sin(pitch)
      fs[0] = fs[1] = clamp(sy / FRONT_LEN, 0.8, 1.6)
      if (pose === 'groom') fs[0] = 1
    }

    // Turns its head to whoever is near (or to the camera, when it is in your arms for a selfie)
    let wantY = 0
    let wantX = 0
    if (watch) {
      rig.neck.updateWorldMatrix(true, false)
      if (pose === 'held') look.copy(camera.position)
      else look.set(me.pos.x, me.pos.y + 1.4, me.pos.z)
      const dx = look.x - n.x
      const dz = look.z - n.z
      const near = Math.hypot(dx, dz)
      if (pose === 'held' || near < 3.5) {
        rig.neck.worldToLocal(look)
        wantY = clamp(Math.atan2(look.x, look.z), -1.2, 1.2)
        wantX = clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.7, 0.5)
      } else wantY = Math.sin(t * 0.37) * 0.55
    }
    s.headY += (wantY - s.headY) * (1 - Math.exp(-5 * dt))
    s.headX += (wantX - s.headX) * (1 - Math.exp(-5 * dt))
    rig.neck.rotation.set(neckX, 0, 0)
    rig.head.rotation.set(headX + (watch ? s.headX : 0), headY + (watch ? s.headY : 0), headZ, 'YXZ')
    // Blinks now and then, and flicks an ear
    if (now > s.blink) s.blink = now + 2500 + Math.random() * 4000
    const blink = s.blink - now < 130 ? 0.1 : 1
    rig.lids.scale.y = Math.min(eyes, blink)
    if (now > s.twitch + 250) s.twitch = now + 3000 + Math.random() * 6000
    const tw = s.twitch < now && pose !== 'sleep' ? Math.sin(((now - s.twitch) / 250) * Math.PI) * 0.6 : 0
    rig.ears.forEach((e, j) => { e.rotation.x = j === 0 ? -tw : 0 })

    rig.front.forEach((l, j) => {
      l.top.rotation.x = fl[j]
      l.top.scale.y = fs[j]
      l.low.rotation.x = fe[j]
    })
    rig.back.forEach((l, j) => {
      l.top.rotation.x = bt[j]
      l.knee.rotation.x = 0.5 + bk[j]
      l.hock.rotation.x = -0.5 + bh[j]
    })
    rig.tail.forEach((seg, j) => {
      seg.rotation.x = j === 0 ? tailUp : j > TAIL - 4 ? tailTip / 3 : tailCurl
      seg.rotation.y = j === 0 ? tailSway : tailSway * 0.5 + (pose === 'sit' || pose === 'groom' || pose === 'pat' || pose === 'sleep' ? tailSway * 0.6 : Math.sin(t * 0.8 - j * 0.5) * 0.05)
    })
    bowl.current.visible = pose === 'eat'
    // Little hearts float up while you pat
    const hz = hearts.current
    hz.visible = pose === 'pat'
    if (hz.visible) hz.children.forEach((c, j) => {
      const u = ((now - fun.pat) / 1400 + j / 3) % 1
      c.position.set(Math.sin(u * 6 + j) * 0.08, 0.55 + u * 0.5, 0.25)
      c.scale.setScalar(0.6 + Math.sin(u * Math.PI) * 0.6)
    })

    // Meows now and then when awake and you are near, and purrs in its sleep when you come close
    const near = Math.hypot(me.pos.x - n.x, me.pos.z - n.z)
    if (pose !== 'sleep' && pose !== 'eat' && near < 14 && now > s.meowAt) {
      meowAt(n.x, 0.4, n.z, kind.voice, near < 4 ? 0.22 : 0.16, pose === 'held' || pose === 'pat' ? 0.1 : Math.random())
      s.meowAt = now + 9000 + Math.random() * 16_000
    }
    if ((pose === 'sleep' && near < 4.5) || pose === 'held') {
      if (now > s.purrAt) {
        purrAt(n.x, pose === 'held' ? me.pos.y + 1 : 0.2, n.z, 3.2, pose === 'held' ? 0.22 : 0.18, kind.voice)
        s.purrAt = now + 3000
      }
      s.purring = now + 600
    }
    if (pose === 'pat') s.purring = now + 600

    // Above it: its name when you are close or holding it, "Zzz" while it sleeps, "purr" while it purrs
    const head = hill(n.x) + 0.62 * size
    const tg = tag.current
    // In your arms its head is under your chin, so its name goes beside it, away from the phone hand
    if (pose === 'held') tg.position.set(n.x + Math.cos(me.ry) * 0.42, g.position.y + 0.4 * size, n.z - Math.sin(me.ry) * 0.42)
    else tg.position.set(n.x, head + (pose === 'sleep' ? -0.05 : 0.12), n.z)
    const named = pose === 'held' || near < 4.5
    tg.children[0].visible = named
    const zz = zzz.current
    zz.visible = pose === 'sleep'
    if (zz.visible) zz.children.forEach((c, j) => {
      const u = (now / 2600 + j / 3) % 1
      c.position.set(0.12 + Math.sin(u * 5 + j) * 0.06 + u * 0.12, (named ? 0.22 : 0) + u * 0.5, 0)
      c.scale.setScalar((0.5 + u * 0.7) * Math.min(1, Math.sin(u * Math.PI) * 2.5))
    })
    const pu = purr.current
    pu.visible = now < s.purring
    if (pu.visible) {
      const u = (now / 1700) % 1
      pu.position.set(-0.2 + Math.sin(now / 180) * 0.025, (named ? 0.22 : 0.05) + u * 0.25, 0)
      pu.scale.setScalar(Math.min(1, Math.sin(u * Math.PI) * 2))
    }
  })

  const bind = <K extends keyof Rig>(k: K) => (o: THREE.Group | null) => { if (o) (r.current as Rig)[k] = o as never }
  const face = coat.flat ? 0.75 : 1
  return (
    <>
      <group ref={bind('root')} scale={kind.size} userData={{ whole: 0.5 }}>
        <Jointed k={`cat${i}`} middle={[0, 0.25, 0]} reach={0.9}>
        <group ref={bind('hips')}>
          {/* Everything on the body is placed from the hips */}
          <group position={[-HIP[0], -HIP[1], -HIP[2]]}>
            <group>
              {/* Chest, waist and haunches, so it narrows behind the ribs */}
              <SoftBall s={[0.2 * f, 0.22 * f, 0.27]} at={[0, 0.27, 0.08]} c={coat.body} />
              <SoftBall s={[0.18 * f, 0.19 * f, 0.44]} at={[0, 0.265, -0.03]} c={coat.body} />
              <SoftBall s={[0.2 * f, 0.2 * f, 0.2]} at={[0, 0.25, -0.13]} c={coat.body} />
              {[-1, 1].map((k) => <SoftBall key={`th${k}`} s={[0.09 * f, 0.17 * f, 0.18]} at={[k * 0.07 * f, 0.215, -0.14]} c={coat.body} />)}
              {/* A pale chest and tummy */}
              <SoftBall s={[0.13 * f, 0.15 * f, 0.13]} at={[0, 0.245, 0.17]} c={coat.belly} />
              <SoftBall s={[0.14 * f, 0.08, 0.22]} at={[0, 0.2, 0.0]} c={coat.belly} />
              {/* Neck, and a ruff for the fluffy one */}
              <SoftBall s={[0.12 * f, 0.14 * f, 0.15]} at={[0, 0.34, 0.2]} c={coat.body} />
              {coat.patches.filter((p) => !p.head).map((p, j) => <SoftBall key={j} s={[p.s[0] * f, p.s[1] * f, p.s[2]]} at={[p.at[0] * f, p.at[1], p.at[2]]} c={p.c} />)}
            </group>
            {/* Front legs: shoulder and elbow, with a soft paw */}
            {[-1, 1].map((k, j) => (
              <group key={`f${k}`} position={[k * SHOULDER[0] * f, HIP[1] + SHOULDER[1], HIP[2] + SHOULDER[2]]} ref={(o) => { if (o) r.current.front[j] = { ...r.current.front[j], top: o } }}>
                <Limb s={[0.06 * f, 0.12, 0.065 * f]} c={coat.body} />
                <group position={[0, -0.115, 0]} ref={(o) => { if (o) r.current.front[j] = { ...r.current.front[j], low: o } }}>
                  <SoftBall s={[0.045, 0.045, 0.05]} c={coat.socks[j]} />
                  <Limb s={[0.042, 0.1, 0.045]} c={coat.socks[j]} />
                  <SoftBall s={[0.05, 0.032, 0.065]} at={[0, -0.104, 0.012]} c={coat.socks[j]} />
                </group>
              </group>
            ))}
            {/* Back legs: hip, knee and hock, the long foot standing on its toes */}
            {[-1, 1].map((k, j) => (
              <group key={`b${k}`} position={[k * 0.075 * f, HIP[1], HIP[2]]} ref={(o) => { if (o) r.current.back[j] = { ...r.current.back[j], top: o } }}>
                <group position={[0, -0.05, 0.045]} rotation-x={0.5} ref={(o) => { if (o) r.current.back[j] = { ...r.current.back[j], knee: o } }}>
                  <Limb s={[0.055 * f, 0.09, 0.06 * f]} c={coat.body} />
                  <group position={[0, -0.09, 0]} rotation-x={-0.5} ref={(o) => { if (o) r.current.back[j] = { ...r.current.back[j], hock: o } }}>
                    <SoftBall s={[0.038, 0.038, 0.042]} c={coat.socks[j + 2]} />
                    <Limb s={[0.036, 0.062, 0.04]} c={coat.socks[j + 2]} />
                    <SoftBall s={[0.048, 0.03, 0.07]} at={[0, -0.062, 0.015]} c={coat.socks[j + 2]} />
                  </group>
                </group>
              </group>
            ))}
            {/* The tail, in segments so it can curl and swish */}
            <group position={[0, HIP[1] + 0.06, HIP[2] - 0.1]}>
              <TailSegment refs={r} j={0} coat={coat} />
            </group>
            {/* The head on its neck */}
            <group position={[0, HIP[1] + NECK[1], HIP[2] + NECK[2]]} ref={bind('neck')}>
              <group ref={bind('head')}>
                <group>
                  <SoftBall s={[0.155 * f, 0.13 * f, 0.135 * f]} at={[0, 0.04, 0.03]} c={coat.head ?? coat.body} />
                  {/* Round cheeks, and a muzzle of two whisker pads with a little chin */}
                  {[-1, 1].map((k) => <SoftBall key={`ch${k}`} s={[0.075 * f, 0.07 * f, 0.08 * f]} at={[k * 0.04 * f, 0.005, 0.055]} c={coat.head ?? coat.body} />)}
                  {[-1, 1].map((k) => <SoftBall key={`mz${k}`} s={[0.042, 0.036, 0.04]} at={[k * 0.017, 0.0, 0.065 + 0.035 * face]} c={coat.muzzle} />)}
                  <SoftBall s={[0.036, 0.026, 0.036]} at={[0, -0.025, 0.06 + 0.03 * face]} c={coat.muzzle} />
                  <SoftBall s={[0.045, 0.04, 0.07]} at={[0, 0.035, 0.06 + 0.02 * face]} c={coat.head ?? coat.body} />
                  <Box s={[0.022, 0.014, 0.012]} at={[0, 0.016, 0.083 + 0.035 * face]} rotation-x={-0.3} c={coat.nose} />
                  {/* Whiskers, fanned out three a side */}
                  {[-1, 1].flatMap((k) => [-0.12, 0, 0.12].map((a) => (
                    <Box key={`w${k}${a}`} s={[0.1, 0.0018, 0.0018]} at={[k * 0.075, 0.003 + a * 0.05, 0.075 + 0.03 * face]} rotation={[0, k * 0.25, k * a]} c={coat.whiskers} glow={0.3} />
                  )))}
                  {coat.patches.filter((p) => p.head).map((p, j) => <SoftBall key={`h${j}`} s={[p.s[0] * f, p.s[1] * f, p.s[2]]} at={p.at} c={p.c} />)}
                </group>
                {/* Ears, each on its own so it can flick */}
                {[-1, 1].map((k, j) => (
                  <group key={`e${k}`} position={[k * 0.052 * f, 0.09 * f, 0.02]} rotation={[-0.15, k * -0.25, k * -0.28]} ref={(o) => { if (o) r.current.ears[j] = o }}>
                    <Ear s={[0.075, 0.085 * (f > 1.1 ? 0.75 : 1), 0.03]} at={[0, 0.03, 0]} c={coat.ears} />
                    <Ear s={[0.045, 0.06 * (f > 1.1 ? 0.75 : 1), 0.02]} at={[0, 0.024, 0.008]} c={coat.inner} />
                  </group>
                ))}
                {/* Almond eyes with slit pupils and a glint, under lids that blink */}
                <group ref={bind('lids')} position={[0, 0.045, 0.07 + 0.012 * f]}>
                  {[-1, 1].map((k) => (
                    <group key={k} position={[k * 0.034, 0, 0]} rotation-y={k * 0.35}>
                      <SoftBall s={[0.034, 0.026, 0.016]} c={coat.eyes} glow={0.45} />
                      <Box s={[0.006, 0.022, 0.006]} at={[0, 0, 0.006]} c="#0c0c10" />
                      <SoftBall s={[0.007, 0.007, 0.004]} at={[k * -0.006, 0.006, 0.009]} c="#ffffff" glow={1} />
                    </group>
                  ))}
                </group>
              </group>
            </group>
          </group>
        </group>
        </Jointed>
        <group ref={bowl} position={[0, 0, 0.27]} visible={false}>
          <Cyl s={[0.2, 0.06, 0.2]} at={[0, 0.03, 0]} c="#3d8fd0" />
          <Ball s={[0.15, 0.03, 0.15]} at={[0, 0.06, 0]} c="#c8763a" />
        </group>
        <group ref={hearts} visible={false}>
          {[0, 1, 2].map((j) => <group key={j}><Ball s={[0.05, 0.05, 0.02]} c="#ff5d8f" glow={1} /></group>)}
        </group>
      </group>
      <group ref={tag}>
        <group><Label text={kind.name} y={0} color="#ffe9a8" /></group>
        <group ref={zzz}>
          {['z', 'Z', 'Z'].map((z, j) => <group key={j}><Label text={z} y={0} color="#cfe3ff" /></group>)}
        </group>
        <group ref={purr}><Label text="purr purr" y={0} color="#ffc2dc" /></group>
      </group>
    </>
  )
}
/** One piece of tail, carrying the next one at its tip. Fluffy tails are wider. */
function TailSegment({ refs, j, coat }: { refs: React.RefObject<{ tail: THREE.Group[] }>; j: number; coat: Coat }) {
  const w = (0.042 - j * 0.0026) * (coat.fluff > 1.1 ? 1.7 : 1)
  const c = coat.tail[Math.min(j, coat.tail.length - 1)]
  return (
    <group ref={(g) => { if (g) refs.current.tail[j] = g }}>
      <SoftBall s={[w, w, w]} c={c} />
      <Cyl s={[w * 0.96, TAIL_SEG, w * 0.96]} at={[0, 0, -TAIL_SEG / 2]} rotation-x={Math.PI / 2} c={c} />
      {j + 1 < TAIL && <group position={[0, 0, -TAIL_SEG]}><TailSegment refs={refs} j={j + 1} coat={coat} /></group>}
    </group>
  )
}

export function Cats() {
  return <>{CATS.map((_, i) => <Cat key={i} i={i} />)}</>
}
