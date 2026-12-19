import { useFrame } from '@react-three/fiber'
import { hill, sizeOf } from '@winter-fest/shared'
import { useRef } from 'react'
import * as THREE from 'three'
import { meowAt, munchAt, purrAt } from '../lib/audio.ts'
import { CATS, type CatState, FEED_MS, PAT_MS, catAt, catFun } from '../lib/cats.ts'
import { me, serverNow } from '../lib/runtime.ts'
import { get, set } from '../lib/store.ts'
import type { Offer } from './Park.tsx'
import { Bake, Ball, Box, Cone, Cyl } from './prims.tsx'

/** Where each cat is drawn now, for prompts. It eases after its route, so a cat put down walks back to it. */
export const catNow = CATS.map(() => ({ x: 0, z: 0, ry: 0, state: 'sit' as CatState, ready: false }))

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
  purrAt(c.x, hill(c.x) + 0.3, c.z, PAT_MS / 1000)
}
export function feedCat(i: number) {
  catFun[i].fed = performance.now()
  const c = catNow[i]
  munchAt(c.x, hill(c.x) + 0.2, c.z, FEED_MS / 1000 - 1.5)
  setTimeout(() => meowAt(catNow[i].x, 0.4, catNow[i].z, CATS[i].voice), FEED_MS - 600)
}
/** Picks the cat up and opens the camera as a selfie. Putting the phone away puts the cat down. */
export function holdCat(i: number) {
  catFun.forEach((f, j) => { f.held = j === i })
  me.pose.cradle = true
  set({ modal: null, phone: 'camera' })
  const c = catNow[i]
  purrAt(c.x, 1, c.z, 3)
}

type Coat = { body: string; belly: string; head: string; ears: string; tail: string; legs: string[]; eyes: string; patches: { at: [number, number, number]; s: [number, number, number]; c: string }[]; fluff: number }
/** Each cat's coat, from what they are. */
const COATS: Coat[] = [
  // Coco: calico, white with patches of orange and black
  { body: '#f6f1ea', belly: '#ffffff', head: '#f6f1ea', ears: '#e08a3c', tail: '#2a2422', legs: ['#ffffff', '#ffffff', '#e08a3c', '#ffffff'], eyes: '#c8e06a', fluff: 1,
    patches: [{ at: [0.06, 0.33, -0.08], s: [0.15, 0.12, 0.2], c: '#e08a3c' }, { at: [-0.08, 0.3, 0.06], s: [0.12, 0.12, 0.16], c: '#2a2422' }, { at: [0.04, 0.47, 0.3], s: [0.11, 0.08, 0.1], c: '#e08a3c' }, { at: [-0.05, 0.48, 0.25], s: [0.08, 0.07, 0.08], c: '#2a2422' }] },
  // Bawihtea: a fluffy Persian, white with a grey saddle and tail
  { body: '#f4f4f2', belly: '#ffffff', head: '#f4f4f2', ears: '#9aa0a8', tail: '#9aa0a8', legs: ['#f4f4f2', '#f4f4f2', '#f4f4f2', '#f4f4f2'], eyes: '#e0a040', fluff: 1.22,
    patches: [{ at: [0, 0.35, -0.06], s: [0.2, 0.1, 0.26], c: '#9aa0a8' }, { at: [0, 0.48, 0.2], s: [0.12, 0.06, 0.08], c: '#b8bdc4' }] },
  // Buanga: ginger tabby with a white chest
  { body: '#e98a35', belly: '#fff4e4', head: '#e98a35', ears: '#d0702a', tail: '#d0702a', legs: ['#e98a35', '#e98a35', '#e98a35', '#e98a35'], eyes: '#a8d050', fluff: 1,
    patches: [-0.14, -0.04, 0.06].map((z) => ({ at: [0, 0.35, z] as [number, number, number], s: [0.2, 0.04, 0.035] as [number, number, number], c: '#b85a1c' })) },
  // Vana: black all over, with bright eyes
  { body: '#1e1c22', belly: '#2a2830', head: '#1e1c22', ears: '#2a2830', tail: '#1e1c22', legs: ['#1e1c22', '#1e1c22', '#1e1c22', '#1e1c22'], eyes: '#e6d84a', fluff: 1, patches: [] },
]

const LEGS: [number, number][] = [[0.07, 0.14], [-0.07, 0.14], [0.07, -0.14], [-0.07, -0.14]]
const TAIL = 5
const toward = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

function Cat({ i }: { i: number }) {
  const coat = COATS[i]
  const kind = CATS[i]
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const eyes = useRef<THREE.Group>(null!)
  const legs = useRef<(THREE.Group | null)[]>([])
  const tail = useRef<(THREE.Group | null)[]>([])
  const bowl = useRef<THREE.Group>(null!)
  const hearts = useRef<THREE.Group>(null!)
  const st = useRef({ t: Math.random() * 10, meowAt: performance.now() + 4000 + Math.random() * 9000, purrAt: 0, frozen: null as null | { x: number; z: number }, wasHeld: false })
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const s = st.current
    const now = performance.now()
    const fun = catFun[i]
    const n = catNow[i]
    const plan = catAt(i, serverNow())
    const g = root.current
    // Putting the phone away puts the cat down at your feet
    if (fun.held && get().phone !== 'camera') {
      fun.held = false
      me.pose.cradle = false
      n.x = me.pos.x + Math.sin(me.ry) * 0.6
      n.z = me.pos.z + Math.cos(me.ry) * 0.6
    }
    const patted = now - fun.pat < PAT_MS
    const eating = now - fun.fed < FEED_MS
    let state: CatState | 'held' | 'pat' | 'eat' = plan.state
    let speed = 0
    if (fun.held) state = 'held'
    else if (patted || eating) {
      // Stays put for you, facing you
      s.frozen ??= { x: n.x, z: n.z }
      n.x = s.frozen.x
      n.z = s.frozen.z
      n.ry = toward(n.ry, Math.atan2(me.pos.x - n.x, me.pos.z - n.z), 1 - Math.exp(-6 * dt))
      state = patted ? 'pat' : 'eat'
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
        state = 'walk'
        speed = v
      } else {
        n.x = plan.x
        n.z = plan.z
        n.ry = toward(n.ry, plan.ry, 1 - Math.exp(-6 * dt))
        speed = plan.state === 'walk' ? kind.speed : 0
      }
    }
    n.state = state === 'held' || state === 'pat' || state === 'eat' ? 'sit' : state
    if (state === 'held') {
      const k = sizeOf(get().players[get().myId]?.look.tall)
      const c = Math.cos(me.ry)
      const sn = Math.sin(me.ry)
      // In your arms against the chest, lying across them
      g.position.set(me.pos.x + sn * 0.27 * k + c * 0.04, me.pos.y + 0.98 * k, me.pos.z + c * 0.27 * k - sn * 0.04)
      g.rotation.set(0, me.ry + Math.PI / 2, 0)
      n.x = g.position.x
      n.z = g.position.z
    } else {
      g.position.set(n.x, hill(n.x), n.z)
      g.rotation.set(0, n.ry, 0)
    }
    s.t += dt * (state === 'walk' ? 6 + speed * 9 : 2)
    const t = s.t
    const b = body.current
    const h = head.current
    // Start from standing, then shape each state
    b.position.set(0, 0, 0)
    b.rotation.set(0, 0, 0)
    b.scale.set(1, 1, 1)
    h.rotation.set(0, 0, 0)
    h.position.set(0, 0, 0)
    eyes.current.scale.set(1, 1, 1)
    let legSwing = 0
    let tailUp = 0.9
    let tailSway = Math.sin(t * 0.8) * 0.25
    let tuck = 1
    if (state === 'walk') {
      legSwing = 0.55
      b.position.y = Math.abs(Math.sin(t)) * 0.012
      h.rotation.x = Math.sin(t * 2) * 0.04
      tailSway = Math.sin(t * 0.5) * 0.2
    } else if (state === 'sit' || state === 'groom' || state === 'pat') {
      // Sitting up on the back legs, front legs straight
      b.rotation.x = -0.55
      b.position.set(0, -0.04, -0.07)
      tailUp = -0.2
      tailSway = Math.sin(t * 0.6) * 0.15 + 0.9
      if (state === 'groom') {
        // Licks a raised front paw, head bobbing
        h.rotation.set(0.55 + Math.sin(t * 7) * 0.12, 0.25, 0)
        eyes.current.scale.y = 0.25
      } else if (state === 'pat') {
        // Head up into your hand, eyes shut, tail swishing happily
        h.rotation.set(-0.35, 0, Math.sin(t * 3) * 0.12)
        eyes.current.scale.y = 0.12
        tailSway = Math.sin(t * 4) * 0.5
      } else h.rotation.y = Math.sin(t * 0.4) * 0.6
    } else if (state === 'eat') {
      // Head down in the bowl
      h.rotation.x = 0.75 + Math.sin(t * 6) * 0.08
      h.position.set(0, -0.08, 0.02)
      b.rotation.x = 0.12
    } else if (state === 'sleep') {
      // Curled up in a ball, tail round the nose, breathing slowly
      const br = 1 + Math.sin(t * 1.3) * 0.03
      b.position.set(0, -0.13, 0)
      b.scale.set(1.15 * br, 0.62, 0.8)
      h.position.set(0.1, -0.2, -0.08)
      h.rotation.set(0.5, 1.7, 0.2)
      eyes.current.scale.y = 0.1
      tuck = 0.25
      // Flat on the ground and wrapped round the front
      tailUp = -0.35
      tailSway = 1.25
    } else if (state === 'held') {
      b.rotation.x = 0.1
      tuck = 0.8
      tailUp = -1.1
      tailSway = 0.2
      h.rotation.set(-0.2, -0.5, 0)
      eyes.current.scale.y = 0.5
    }
    legs.current.forEach((l, j) => {
      if (!l) return
      const phase = j === 0 || j === 3 ? 0 : Math.PI
      l.rotation.x = Math.sin(t + phase) * legSwing + (state === 'groom' && j === 0 ? -1.3 : 0) + (state === 'held' ? 0.5 : 0)
      l.scale.y = tuck
      // Sitting folds the back legs under
      if ((state === 'sit' || state === 'groom' || state === 'pat') && j >= 2) l.scale.y = 0.45
    })
    tail.current.forEach((seg, j) => {
      if (!seg) return
      seg.rotation.x = j === 0 ? tailUp : state === 'sleep' ? 0 : 0.18 + (state === 'walk' ? 0.1 : 0)
      seg.rotation.y = tailSway * (0.25 + j * 0.06)
    })
    bowl.current.visible = state === 'eat'
    // Little hearts float up while you pat
    const hz = hearts.current
    hz.visible = state === 'pat'
    if (hz.visible) hz.children.forEach((c, j) => {
      const u = ((now - fun.pat) / 1400 + j / 3) % 1
      c.position.set(Math.sin(u * 6 + j) * 0.08, 0.55 + u * 0.5, 0.25)
      c.scale.setScalar(0.6 + Math.sin(u * Math.PI) * 0.6)
    })
    // Meows now and then when awake and you are near, and purrs in its sleep
    const near = Math.hypot(me.pos.x - n.x, me.pos.z - n.z)
    if (state !== 'sleep' && near < 14 && now > s.meowAt) {
      meowAt(n.x, 0.4, n.z, kind.voice, near < 4 ? 0.22 : 0.16)
      s.meowAt = now + 9000 + Math.random() * 16_000
    }
    if (state === 'sleep' && near < 4.5 && now > s.purrAt) {
      purrAt(n.x, 0.2, n.z, 3.2, 0.18)
      s.purrAt = now + 3500
    }
  })
  const f = coat.fluff
  return (
    <group ref={root} scale={kind.size}>
      <group ref={body}>
        <Bake k={`cat${i}body`}>
          <Ball s={[0.22 * f, 0.21 * f, 0.44]} at={[0, 0.26, 0]} c={coat.body} />
          <Ball s={[0.17 * f, 0.17 * f, 0.2]} at={[0, 0.24, 0.13]} c={coat.belly} />
          {coat.patches.filter((p) => p.at[1] < 0.42).map((p, j) => <Ball key={j} s={p.s} at={p.at} c={p.c} />)}
          {f > 1.1 && [-1, 1].map((k) => <Ball key={k} s={[0.12, 0.14, 0.16]} at={[k * 0.08, 0.22, 0.16]} c={coat.belly} />)}
        </Bake>
        {/* The head, with the ears and eyes on it */}
        <group position={[0, 0.38, 0.22]}>
          <group ref={head}>
            <Bake k={`cat${i}head`}>
              <Ball s={[0.19 * f, 0.17 * f, 0.17 * f]} at={[0, 0.04, 0.04]} c={coat.head} />
              <Ball s={[0.09, 0.06, 0.07]} at={[0, 0.0, f > 1.1 ? 0.11 : 0.13]} c={coat.belly} />
              <Ball s={[0.025, 0.018, 0.02]} at={[0, 0.025, f > 1.1 ? 0.14 : 0.165]} c="#e8909c" />
              {[-1, 1].map((k) => <Cone key={k} s={[0.07, 0.09, 0.05]} at={[k * 0.06, 0.15, 0.03]} rotation-z={-k * 0.25} c={coat.ears} />)}
              {[-1, 1].map((k) => <Cone key={`in${k}`} s={[0.04, 0.06, 0.03]} at={[k * 0.06, 0.14, 0.05]} rotation-z={-k * 0.25} c="#e8a0aa" />)}
              {coat.patches.filter((p) => p.at[1] >= 0.42).map((p, j) => <Ball key={`h${j}`} s={p.s} at={[p.at[0], p.at[1] - 0.38 + 0.04, p.at[2] - 0.22]} c={p.c} />)}
            </Bake>
            <group ref={eyes} position={[0, 0.06, f > 1.1 ? 0.1 : 0.115]}>
              {[-1, 1].map((k) => <Ball key={k} s={[0.035, 0.035, 0.02]} at={[k * 0.045, 0, 0]} c={coat.eyes} glow={0.6} />)}
              {[-1, 1].map((k) => <Box key={`p${k}`} s={[0.008, 0.028, 0.01]} at={[k * 0.045, 0, 0.01]} c="#101014" />)}
            </group>
          </group>
        </group>
        {LEGS.map(([x, z], j) => (
          <group key={j} ref={(g) => { legs.current[j] = g }} position={[x * f, 0.2, z]}>
            <Cyl s={[0.05, 0.2, 0.05]} at={[0, -0.1, 0]} c={coat.legs[j]} />
            <Ball s={[0.055, 0.03, 0.07]} at={[0, -0.19, 0.01]} c={coat.legs[j]} />
          </group>
        ))}
        {/* The tail, in segments so it can curl and swish */}
        <group position={[0, 0.3, -0.2]}>
          <TailSegment refs={tail} j={0} c={coat.tail} f={f} />
        </group>
      </group>
      <group ref={bowl} position={[0, 0, 0.42]} visible={false}>
        <Cyl s={[0.2, 0.06, 0.2]} at={[0, 0.03, 0]} c="#3d8fd0" />
        <Ball s={[0.15, 0.03, 0.15]} at={[0, 0.06, 0]} c="#c8763a" />
      </group>
      <group ref={hearts} visible={false}>
        {[0, 1, 2].map((j) => <Ball key={j} s={[0.05, 0.05, 0.02]} at={[0, 0, 0]} c="#ff5d8f" glow={1} />)}
      </group>
    </group>
  )
}
/** One piece of tail, carrying the next one at its tip. */
function TailSegment({ refs, j, c, f }: { refs: React.RefObject<(THREE.Group | null)[]>; j: number; c: string; f: number }) {
  const len = 0.085
  const w = (0.04 - j * 0.004) * f
  return (
    <group ref={(g) => { refs.current[j] = g }}>
      <Cyl s={[w, len, w]} at={[0, 0, -len / 2]} rotation-x={Math.PI / 2} c={c} />
      {j + 1 < TAIL && <group position={[0, 0, -len]}><TailSegment refs={refs} j={j + 1} c={c} f={f} /></group>}
    </group>
  )
}

export function Cats() {
  return <>{CATS.map((_, i) => <Cat key={i} i={i} />)}</>
}
