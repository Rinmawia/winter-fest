import { useFrame } from '@react-three/fiber'
import { hill, stickRise, sizeOf, tallOf } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reach } from '../lib/farSight.ts'
import { CLOVER_CARD, breathe, clover, fun, pull, startFetch, stepClover, stick } from '../lib/clover.ts'
import { me } from '../lib/runtime.ts'
import { get, set } from '../lib/store.ts'
import type { Offer } from './Park.tsx'
import { Label } from './Players.tsx'
import { Ball, Box, Cyl, Live, primOf } from './prims.tsx'
import { Jointed } from './jointed.tsx'

/** Walk up to Clover to read the card, pat, feed, take a selfie or play fetch. */
export function cloverOffers(offer: Offer) {
  if (!clover.ready || fun.held) return
  const y = hill(clover.x, clover.z) + 1.15
  const { fetch, touch } = get()
  // On a touch screen the button for it is right at the thumb
  if (fetch === 'wait' && !touch) offer(clover.x, clover.z, 4, 'clover-again', 'Throw the stick again', startFetch, y)
  else if (!fetch) offer(clover.x, clover.z, 2.4, 'clover', `${CLOVER_CARD.name}, the ${CLOVER_CARD.breed}`, () => set({ modal: { k: 'clover' } }), y)
}

const SoftBall = primOf(new THREE.SphereGeometry(0.5, 22, 14))
/** A limb that narrows towards its lower end, one metre long from its top at the origin, downwards. */
const Limb = primOf(new THREE.CylinderGeometry(0.5, 0.42, 1, 12, 1).translate(0, -0.5, 0))

// The coat, from Rin's two photos: fawn, with a white collar, chest, blaze and socks, and a dark mask
const FAWN = '#b8783c'
const FOLD = '#a2652f'
const WHITE = '#f5efe6'
const MASK = '#2f2622'
const RIM = '#54392a'
const MUZZLE = '#d9d0c8'
const PINK = '#d39a92'

type V3 = [number, number, number]
const HIP: V3 = [0, 0.25, -0.2]
const SHOULDER: V3 = [0.13, 0.24, 0.15]
const NECK: V3 = [0, 0.37, 0.25]
const FRONT_LEN = 0.225
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const look = new THREE.Vector3()
/** Further off than this Clover is not drawn at all. */
const SEEN = 110

interface Rig {
  root: THREE.Group; hips: THREE.Group; neck: THREE.Group; head: THREE.Group; lids: THREE.Group; tail: THREE.Group; tongue: THREE.Group; ears: THREE.Group[]
  front: { top: THREE.Group; low: THREE.Group }[]
  back: { top: THREE.Group; low: THREE.Group }[]
  mouthful: THREE.Group; bowl: THREE.Group; hearts: THREE.Group; tag: THREE.Group; name: THREE.Group; zzz: THREE.Group; loose: THREE.Group
}
type One = { [K in keyof Rig]: Rig[K] extends THREE.Group ? K : never }[keyof Rig]

/** The stick to fetch, lying along x. */
function Stick() {
  return (
    <>
      <Cyl s={[0.035, 0.42, 0.035]} rotation-z={Math.PI / 2} c="#7a5230" />
      <Cyl s={[0.022, 0.12, 0.022]} at={[0.07, 0.045, 0]} rotation-z={-0.7} c="#8a6038" />
      <Ball s={[0.037, 0.037, 0.037]} at={[0.21, 0, 0]} c="#c79a63" />
      <Ball s={[0.037, 0.037, 0.037]} at={[-0.21, 0, 0]} c="#c79a63" />
    </>
  )
}

export function Clover() {
  const r = useRef({ front: [], back: [], ears: [] } as unknown as Rig)
  const st = useRef({ t: 0, blink: 0, headX: 0, headY: 0, sit: 0 })
  const bind = (k: One) => (o: THREE.Group | null) => { if (o) r.current[k] = o }
  useFrame(({ camera }, raw) => {
    const rig = r.current
    const dt = Math.min(raw, 0.05)
    // On the clock, so a page that draws slowly does not fall behind the walk
    stepClover(Math.min(raw, 0.25))
    const c = clover
    const s = st.current
    const g = rig.root
    const now = performance.now()
    const y0 = hill(c.x, c.z)
    const seen = Math.hypot(camera.position.x - c.x, camera.position.y - y0, camera.position.z - c.z) < reach(SEEN)
    g.visible = rig.tag.visible = seen
    rig.loose.visible = stick.seen !== 'no' && stick.seen !== 'mouth'
    if (rig.loose.visible) {
      if (stick.seen === 'hand') {
        // Held over the shoulder, and further back the harder you pull
        const k = sizeOf(tallOf(get().players[get().myId]?.look))
        const [sx, cz] = [Math.sin(me.ry), Math.cos(me.ry)]
        const back = 0.05 + pull.power * 0.4
        rig.loose.position.set(me.pos.x - sx * back - cz * 0.36 * k, me.pos.y + (1.95 - pull.power * 0.15) * k, me.pos.z - cz * back + sx * 0.36 * k)
        rig.loose.rotation.set(0, me.ry + 0.3, 0.2)
      } else {
        rig.loose.position.set(stick.x, stick.y, stick.z)
        rig.loose.rotation.set(stick.spin, stick.ry, 0, 'YXZ')
      }
    }
    if (!seen) return
    const { pose, speed } = c
    if (pose === 'held') {
      const k = sizeOf(tallOf(get().players[get().myId]?.look))
      const [sn, cs] = [Math.sin(me.ry), Math.cos(me.ry)]
      g.position.set(me.pos.x + sn * 0.3 * k - cs * 0.04, me.pos.y + 0.98 * k - 0.36, me.pos.z + cs * 0.3 * k + sn * 0.04)
      g.rotation.set(0, me.ry, 0)
      g.scale.setScalar(0.86)
      c.x = g.position.x
      c.z = g.position.z
    } else {
      g.position.set(c.x, y0, c.z)
      // Leans with the slope, as four feet on the ground do
      const [fx, fz] = [Math.sin(c.ry) * 0.25, Math.cos(c.ry) * 0.25]
      g.rotation.set(Math.atan2(hill(c.x - fx, c.z - fz) - hill(c.x + fx, c.z + fz), 0.5) * 0.8, c.ry, 0, 'YXZ')
      g.scale.setScalar(1)
    }
    const moving = pose === 'walk' || pose === 'run' || pose === 'carry'
    const fast = clamp((speed - 1.2) / 2.5, 0, 1)
    s.t += dt * (moving ? 3.5 + speed * 4.2 : 2)
    const t = s.t

    let [pitch, roll, headX, headY, headZ, neckX] = [0, 0, 0, 0, 0, 0]
    let [hy, hz] = [HIP[1], HIP[2]]
    let [eyes, tongue, wag] = [1, 0, Math.sin(now / 160) * 0.25]
    let breath = 0
    const fl = [0, 0]; const fe = [0, 0]; const bt = [0, 0]; const bk = [0, 0]
    let stretch = 1
    let watch = false
    const sitDown = () => {
      pitch = -0.62
      hy = 0.135
      hz = -0.17
      for (let j = 0; j < 2; j++) { fl[j] = -pitch; bt[j] = -0.95; bk[j] = 0.1 }
      neckX = 0.42
      watch = true
    }
    if (moving) {
      // Strolls with a roll of the shoulders. Faster, both front legs reach out together, then both back legs
      const amp = 0.36 + fast * 0.5
      for (let j = 0; j < 2; j++) {
        const ph = t + (j ? Math.PI * (1 - fast * 0.85) : 0)
        fl[j] = Math.sin(ph) * amp
        fe[j] = -Math.max(0, Math.cos(ph)) * 0.9 * amp
        const bp = ph + Math.PI
        bt[j] = Math.sin(bp) * amp
        bk[j] = Math.max(0, Math.cos(bp)) * 0.9 * amp
      }
      hy += Math.abs(Math.sin(t)) * (0.008 + fast * 0.05)
      pitch = Math.sin(t + 0.6) * 0.1 * fast
      roll = Math.sin(t) * 0.055 * (1 - fast)
      headX = Math.sin(t * 2) * 0.04 - (pose === 'carry' ? 0.22 : 0)
      tongue = pose === 'run' ? 1 : 0
      breath = fast
    } else if (pose === 'sniff' || pose === 'pick') {
      // Nose to the ground
      neckX = 0.95
      headX = 0.3 + Math.sin(t * (pose === 'pick' ? 3 : 5)) * 0.07
      headY = pose === 'pick' ? 0 : Math.sin(t * 0.9) * 0.35
      pitch = 0.16
      hy += 0.01
      for (let j = 0; j < 2; j++) { fl[j] = -pitch - 0.25; fe[j] = 0.1; bt[j] = -pitch }
    } else if (pose === 'wait' && get().fetch === 'aim' && now % 5200 < 2600) {
      // A play bow: chest down, bottom up, wagging all over
      pitch = 0.42
      hy = 0.27
      for (let j = 0; j < 2; j++) { fl[j] = -1.5; fe[j] = 0.1; bt[j] = -pitch }
      headX = -0.6
      wag = Math.sin(now / 55) * 0.8
      roll = Math.sin(now / 110) * 0.05
      tongue = 1
      watch = true
    } else if (pose === 'sit' || pose === 'wait' || pose === 'pat') {
      sitDown()
      if (pose === 'pat') {
        headX = -0.3
        headZ = Math.sin(t * 2.4) * 0.16
        eyes = 0.12
        wag = Math.sin(now / 60) * 0.8
        tongue = 1
        watch = false
      } else if (pose === 'wait') { wag = Math.sin(now / 65) * 0.7; tongue = 1; breath = 0.6 }
      else { tongue = Math.sin(now / 9000) > 0.2 ? 1 : 0; breath = tongue * 0.4 }
    } else if (pose === 'eat') {
      neckX = 0.95
      headX = 0.25 + Math.sin(t * 6) * 0.08
      pitch = 0.16
      wag = Math.sin(now / 80) * 0.6
      for (let j = 0; j < 2; j++) { fl[j] = -pitch - 0.2; bt[j] = -pitch }
    } else if (pose === 'flop') {
      // Flat on the belly like a rug, legs out both ways, chin on the ground, snoring
      hy = 0.13 + Math.sin(now / 650) * 0.006
      pitch = 0.06
      for (let j = 0; j < 2; j++) { fl[j] = -1.5; fe[j] = -0.05; bt[j] = 1.45; bk[j] = 0.1 }
      neckX = 0.42
      headX = -0.2
      headZ = 0.12
      eyes = 0.07
      wag = 0
    } else if (pose === 'held') {
      pitch = -1.2
      hz = 0
      for (let j = 0; j < 2; j++) { fl[j] = 0.35; fe[j] = -1.1; bt[j] = 0.9; bk[j] = 0.3 }
      neckX = 0.95
      tongue = 1
      watch = true
    }
    if (pose === 'sit' || (pose === 'wait' && pitch < 0) || pose === 'pat') {
      // The front paws reach the ground when the chest comes up
      const sy = hy + (SHOULDER[1] - HIP[1]) * Math.cos(pitch) - (SHOULDER[2] - HIP[2]) * Math.sin(pitch)
      stretch = clamp(sy / FRONT_LEN, 0.8, 1.6)
    }
    rig.hips.position.set(0, hy, hz)
    rig.hips.rotation.set(pitch, 0, roll)

    let [wantX, wantY] = [0, 0]
    if (watch) {
      rig.neck.updateWorldMatrix(true, false)
      if (pose === 'held') look.copy(camera.position)
      else look.set(me.pos.x, me.pos.y + 1.4, me.pos.z)
      if (pose === 'held' || Math.hypot(look.x - c.x, look.z - c.z) < 5) {
        rig.neck.worldToLocal(look)
        wantY = clamp(Math.atan2(look.x, look.z), -1, 1)
        wantX = clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.6, 0.4)
      } else wantY = Math.sin(t * 0.3) * 0.5
    }
    s.headX += (wantX - s.headX) * (1 - Math.exp(-5 * dt))
    s.headY += (wantY - s.headY) * (1 - Math.exp(-5 * dt))
    rig.neck.rotation.set(neckX, 0, 0)
    rig.head.rotation.set(headX + s.headX, headY + s.headY, headZ, 'YXZ')
    if (now > s.blink) s.blink = now + 2200 + Math.random() * 4000
    rig.lids.scale.y = Math.min(eyes, s.blink - now < 140 ? 0.1 : 1)
    // The tongue goes in and out with every breath
    const out = tongue && stick.seen !== 'mouth' ? 0.8 + Math.sin(now / 57) * 0.2 : 0.01
    rig.tongue.scale.set(out > 0.1 ? 1 : 0.01, out > 0.1 ? 1 : 0.01, out)
    rig.tail.rotation.y = wag
    rig.ears.forEach((e, j) => { e.rotation.x = -fast * 0.5 * Math.abs(Math.sin(t)) + (j ? 1 : -1) * 0.02 })
    rig.front.forEach((l, j) => { l.top.rotation.x = fl[j]; l.top.scale.y = stretch; l.low.rotation.x = fe[j] })
    rig.back.forEach((l, j) => { l.top.rotation.x = bt[j]; l.low.rotation.x = bk[j] })
    rig.mouthful.visible = stick.seen === 'mouth'
    rig.bowl.visible = pose === 'eat'
    rig.hearts.visible = pose === 'pat'
    if (rig.hearts.visible) rig.hearts.children.forEach((h, j) => {
      const u = ((now - fun.pat) / 1400 + j / 3) % 1
      h.position.set(Math.sin(u * 6 + j) * 0.1, 0.7 + u * 0.5, 0.25)
      h.scale.setScalar(0.7 + Math.sin(u * Math.PI) * 0.7)
    })
    const near = Math.hypot(me.pos.x - c.x, me.pos.z - c.z)
    if (near < 9 && (pose === 'flop' || breath > 0.3)) breathe(pose === 'flop' ? 'snore' : 'pant')

    const tg = rig.tag
    if (pose === 'held') tg.position.set(c.x + Math.cos(me.ry) * 0.5, g.position.y + 0.45, c.z - Math.sin(me.ry) * 0.5)
    else tg.position.set(c.x, y0 + (pose === 'flop' ? 0.62 : 0.85), c.z)
    rig.name.visible = pose === 'held' || near < 5.5
    rig.zzz.visible = pose === 'flop'
    if (rig.zzz.visible) rig.zzz.children.forEach((z, j) => {
      const u = (now / 2600 + j / 3) % 1
      z.position.set(0.12 + Math.sin(u * 5 + j) * 0.06 + u * 0.12, (rig.name.visible ? 0.22 : 0) + u * 0.5, 0)
      z.scale.setScalar((0.5 + u * 0.7) * Math.min(1, Math.sin(u * Math.PI) * 2.5))
    })
  })

  return (
    <>
      <group ref={bind('root')} userData={{ whole: 0.6 }}>
        <Jointed k="clover" middle={[0, 0.3, 0]} reach={1.1}>
          <group ref={bind('hips')}>
            {/* Everything on the body is placed from the ground between the feet */}
            <group position={[-HIP[0], -HIP[1], -HIP[2]]}>
              <SoftBall s={[0.4, 0.35, 0.36]} at={[0, 0.3, 0.1]} c={FAWN} />
              <SoftBall s={[0.36, 0.32, 0.52]} at={[0, 0.305, -0.04]} c={FAWN} />
              <SoftBall s={[0.33, 0.3, 0.28]} at={[0, 0.3, -0.2]} c={FAWN} />
              {[-1, 1].map((k) => <SoftBall key={`th${k}`} s={[0.14, 0.25, 0.23]} at={[k * 0.115, 0.24, -0.2]} c={FAWN} />)}
              {/* The white collar over the shoulders, the broad chest and the belly */}
              <SoftBall s={[0.345, 0.33, 0.24]} at={[0, 0.355, 0.2]} c={WHITE} />
              <SoftBall s={[0.31, 0.28, 0.2]} at={[0, 0.255, 0.235]} c={WHITE} />
              <SoftBall s={[0.29, 0.16, 0.44]} at={[0, 0.2, 0]} c={WHITE} />
              {[-1, 1].map((k, j) => (
                <group key={`f${k}`} position={[k * SHOULDER[0], SHOULDER[1], SHOULDER[2]]} ref={(o) => { if (o) r.current.front[j] = { ...r.current.front[j], top: o } }}>
                  <SoftBall s={[0.13, 0.16, 0.14]} at={[0, -0.01, 0]} c={FAWN} />
                  <Limb s={[0.105, 0.12, 0.11]} c={FAWN} />
                  <group position={[0, -0.11, 0]} ref={(o) => { if (o) r.current.front[j] = { ...r.current.front[j], low: o } }}>
                    <SoftBall s={[0.106, 0.085, 0.11]} c={WHITE} />
                    <Limb s={[0.085, 0.1, 0.09]} c={WHITE} />
                    <SoftBall s={[0.105, 0.055, 0.13]} at={[0, -0.1, 0.02]} c={WHITE} />
                    {[-1, 0, 1].map((q) => <SoftBall key={q} s={[0.034, 0.032, 0.04]} at={[q * 0.03, -0.106, 0.074]} c={WHITE} />)}
                  </group>
                </group>
              ))}
              {[-1, 1].map((k, j) => (
                <group key={`b${k}`} position={[k * 0.115, 0.22, -0.2]} ref={(o) => { if (o) r.current.back[j] = { ...r.current.back[j], top: o } }}>
                  <Limb s={[0.105, 0.12, 0.12]} c={FAWN} />
                  <group position={[0, -0.11, 0]} ref={(o) => { if (o) r.current.back[j] = { ...r.current.back[j], low: o } }}>
                    <SoftBall s={[0.104, 0.08, 0.118]} c={WHITE} />
                    <Limb s={[0.075, 0.085, 0.08]} c={WHITE} />
                    <SoftBall s={[0.095, 0.05, 0.13]} at={[0, -0.085, 0.022]} c={WHITE} />
                  </group>
                </group>
              ))}
              {/* A bulldog's stub of a tail */}
              <group position={[0, 0.36, -0.32]} ref={bind('tail')}>
                <SoftBall s={[0.07, 0.06, 0.09]} at={[0, 0, -0.02]} c={FAWN} />
                <SoftBall s={[0.045, 0.045, 0.06]} at={[0, 0.012, -0.06]} c={FOLD} />
              </group>
              <group position={NECK} ref={bind('neck')}>
                <SoftBall s={[0.27, 0.25, 0.2]} at={[0, -0.01, -0.01]} c={WHITE} />
                <group ref={bind('head')}>
                  <SoftBall s={[0.31, 0.25, 0.26]} at={[0, 0.09, 0.07]} c={FAWN} />
                  {[-1, 1].map((k) => <SoftBall key={`ck${k}`} s={[0.14, 0.2, 0.17]} at={[k * 0.095, 0.035, 0.09]} c={FAWN} />)}
                  {/* The blaze, wide on the forehead, and the folds beside it */}
                  <SoftBall s={[0.1, 0.13, 0.2]} at={[0, 0.158, 0.085]} c={WHITE} />
                  <SoftBall s={[0.06, 0.12, 0.1]} at={[0, 0.125, 0.155]} c={WHITE} />
                  {[-1, 1].map((k) => <SoftBall key={`fd${k}`} s={[0.075, 0.03, 0.06]} at={[k * 0.075, 0.165, 0.155]} rotation-z={k * -0.35} c={FOLD} />)}
                  {[-1, 1].map((k) => <SoftBall key={`fc${k}`} s={[0.03, 0.12, 0.08]} at={[k * 0.137, 0.045, 0.125]} rotation-z={k * 0.2} c={FOLD} />)}
                  {/* The dark mask round the eyes */}
                  {[-1, 1].map((k) => <SoftBall key={`mk${k}`} s={[0.096, 0.082, 0.06]} at={[k * 0.082, 0.114, 0.163]} c={RIM} />)}
                  {/* A short, broad muzzle: a fold over the nose, hanging lips with dark edges, and the lower jaw in front */}
                  <SoftBall s={[0.2, 0.13, 0.13]} at={[0, 0.045, 0.18]} c={MUZZLE} />
                  <SoftBall s={[0.14, 0.04, 0.06]} at={[0, 0.1, 0.205]} c={MUZZLE} />
                  {[-1, 1].map((k) => <SoftBall key={`lp${k}`} s={[0.1, 0.14, 0.12]} at={[k * 0.063, 0, 0.18]} rotation-z={k * 0.18} c={MUZZLE} />)}
                  {[-1, 1].map((k) => <SoftBall key={`le${k}`} s={[0.082, 0.06, 0.105]} at={[k * 0.08, -0.05, 0.172]} c={MASK} />)}
                  <SoftBall s={[0.11, 0.075, 0.07]} at={[0, 0.045, 0.222]} c={MASK} />
                  <SoftBall s={[0.082, 0.052, 0.05]} at={[0, 0.07, 0.245]} c="#171313" />
                  {[-1, 1].map((k) => <SoftBall key={`ns${k}`} s={[0.018, 0.016, 0.012]} at={[k * 0.02, 0.066, 0.268]} c="#000000" />)}
                  <SoftBall s={[0.115, 0.06, 0.1]} at={[0, -0.045, 0.19]} c={MASK} />
                  <SoftBall s={[0.09, 0.03, 0.06]} at={[0, -0.068, 0.2]} c={PINK} />
                  {[-1, 1].map((k) => <Box key={`tt${k}`} s={[0.012, 0.016, 0.008]} at={[k * 0.026, -0.012, 0.236]} c="#fffaf0" />)}
                  <group position={[0, -0.022, 0.215]} rotation-x={0.75} ref={bind('tongue')}>
                    <SoftBall s={[0.055, 0.016, 0.1]} at={[0, 0, 0.045]} c="#ec8f98" />
                  </group>
                  {/* Small ears, folded over to the sides, with dark tips */}
                  {[-1, 1].map((k, j) => (
                    <group key={`e${k}`} position={[k * 0.118, 0.175, 0.045]} rotation-z={k * -0.5} ref={(o) => { if (o) r.current.ears[j] = o }}>
                      <SoftBall s={[0.09, 0.045, 0.08]} at={[k * 0.02, 0, 0]} c={FAWN} />
                      <SoftBall s={[0.035, 0.1, 0.085]} at={[k * 0.058, -0.035, 0.008]} rotation-z={k * 0.35} c={FOLD} />
                      <SoftBall s={[0.034, 0.06, 0.065]} at={[k * 0.076, -0.07, 0.012]} rotation-z={k * 0.35} c="#5d4334" />
                    </group>
                  ))}
                  {/* Soft brown eyes, a little droopy */}
                  <group position={[0, 0.117, 0.186]} ref={bind('lids')}>
                    {[-1, 1].map((k) => (
                      <group key={k} position={[k * 0.08, 0, 0]} rotation-y={k * 0.3}>
                        <SoftBall s={[0.066, 0.056, 0.024]} at={[0, 0, -0.001]} c="#1d1613" />
                        <SoftBall s={[0.056, 0.045, 0.028]} at={[0, -0.001, 0.003]} c="#f3ece4" />
                        <SoftBall s={[0.038, 0.041, 0.026]} at={[k * -0.003, 0.001, 0.0075]} c="#4a2a18" />
                        <SoftBall s={[0.012, 0.012, 0.007]} at={[-0.007, 0.009, 0.02]} c="#ffffff" glow={1} />
                        <SoftBall s={[0.052, 0.011, 0.02]} at={[0, -0.023, 0.006]} c={PINK} />
                      </group>
                    ))}
                  </group>
                  <Live>
                    <group position={[0, -0.02, 0.245]} visible={false} ref={bind('mouthful')}><Stick /></group>
                  </Live>
                </group>
              </group>
            </group>
          </group>
        </Jointed>
        <group ref={bind('bowl')} position={[0, 0, 0.5]} visible={false}>
          <Cyl s={[0.26, 0.08, 0.26]} at={[0, 0.04, 0]} c="#3d9a5a" />
          <Ball s={[0.2, 0.04, 0.2]} at={[0, 0.08, 0]} c="#9a5a30" />
        </group>
        <group ref={bind('hearts')} visible={false}>
          {[0, 1, 2].map((j) => <group key={j}><Ball s={[0.06, 0.06, 0.02]} c="#ff5d8f" glow={1} /></group>)}
        </group>
      </group>
      <group ref={bind('loose')} visible={false}><Stick /></group>
      <group ref={bind('tag')}>
        <group ref={bind('name')}><Label text={`${CLOVER_CARD.name} ${CLOVER_CARD.mark}`} y={0} color="#c9f2c0" /></group>
        <group ref={bind('zzz')}>{['z', 'Z', 'Z'].map((z, j) => <group key={j}><Label text={z} y={0} color="#cfe3ff" /></group>)}</group>
      </group>
      <Aim />
    </>
  )
}

/** While you pull back: a dotted line along the flight, and a ring where the stick will come down. */
const DOTS = 16
function Aim() {
  const { group, dots, ring } = useMemo(() => {
    const flat = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false })
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), flat('#ffffff', 0.9), DOTS)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 36).rotateX(-Math.PI / 2), flat('#ffd98a', 0.95))
    const group = new THREE.Group()
    for (const o of [dots, ring]) { o.frustumCulled = false; o.raycast = () => {}; group.add(o) }
    group.visible = false
    return { group, dots, ring }
  }, [])
  const tmp = useRef({ m: new THREE.Matrix4(), n: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) })
  useFrame(() => {
    group.visible = pull.on && get().fetch === 'aim'
    if (!group.visible) return
    const { m, n, up } = tmp.current
    const [x, z] = pull.to
    const [x0, z0] = [me.pos.x, me.pos.z]
    const d = Math.hypot(x - x0, z - z0)
    const y = hill(x, z)
    const y0 = hill(x0, z0) + 1.7
    for (let i = 0; i < DOTS; i++) {
      // The dots run along the way it will fly
      const k = (i + ((performance.now() / 500) % 1)) / DOTS
      const w = 0.6 + 0.6 * (1 - k)
      m.makeScale(w, w, w).setPosition(x0 + (x - x0) * k, y0 + (y + 0.04 - y0) * k + stickRise(d, k), z0 + (z - z0) * k)
      dots.setMatrixAt(i, m)
    }
    dots.instanceMatrix.needsUpdate = true
    ring.position.set(x, y + 0.08, z)
    ring.quaternion.setFromUnitVectors(up, n.set(hill(x - 0.4, z) - hill(x + 0.4, z), 0.8, hill(x, z - 0.4) - hill(x, z + 0.4)).normalize())
    ring.scale.setScalar(1 + Math.sin(performance.now() / 160) * 0.06)
    ;(ring.material as THREE.MeshBasicMaterial).color.set(pull.cut ? '#ff9a7a' : '#ffd98a')
  })
  return <primitive object={group} />
}
