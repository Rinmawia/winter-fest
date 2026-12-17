import { useFrame } from '@react-three/fiber'
import { Anim, type AvatarLook, type ItemId, PhoneBit, RIDES, isBlaster } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Pose } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { shade } from './clay.ts'
import { OPEN, SHUT, faceOf } from './face.ts'
import { Bake, Ball, Box, Cone, Cyl, Live, bakedMat, makeCanvas } from './prims.tsx'
import { JOINT, dressed } from './wardrobe.ts'

/** Extra animation codes that only the band uses. */
export const Band = { guitar: 20, drums: 21, sing: 22, keys: 23 } as const

const SIZE = { short: 0.92, regular: 1, tall: 1.07 }

/** Toy-like figure, about 1.8 m tall, feet at the origin, facing +z. */
export function Avatar({ look, pose, hold, phone = 0 }: { look: AvatarLook; pose: Pose; hold: ItemId | null; phone?: number }) {
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const armL = useRef<THREE.Group>(null!)
  const armR = useRef<THREE.Group>(null!)
  const legL = useRef<THREE.Group>(null!)
  const legR = useRef<THREE.Group>(null!)
  const hand = useRef<THREE.Group>(null!)
  const item = useRef<THREE.Group>(null)
  const mobile = useRef<THREE.Group>(null)
  const wheels = useRef<THREE.Group>(null)
  const peace = useRef<THREE.Group>(null!)
  const face = useRef<THREE.Mesh>(null!)
  const q = useStore((s) => s.quality)
  const seed = useRef(Math.random() * 10)
  const { geo, hold: keep } = useMemo(() => dressed(look), [look, q])
  useEffect(() => keep(), [keep])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + seed.current
    const a = pose.anim
    const s = Math.sin
    // [armL.x, armR.x, armL.z, armR.z, legL.x, legR.x, body.y, body.yaw, head.x, head.yaw, head.tilt, leg spread]
    let p = [s(t * 1.6) * 0.04, -s(t * 1.6) * 0.04, 0.06, -0.06, 0, 0, 0, 0, s(t * 0.9) * 0.04]
    if (a === Anim.walk) {
      const w = s(t * 10)
      p = [w * 0.8, -w * 0.8, 0.05, -0.05, -w * 0.8, w * 0.8, Math.abs(Math.cos(t * 10)) * 0.05, 0, 0]
    } else if (a === Anim.jump) p = [-2.7, -2.7, 0.3, -0.3, 0.4, -0.3, 0, 0, -0.15]
    else if (a === Anim.wave) p = [0, -2.8, 0.08, -0.35 + s(t * 9) * 0.35, 0, 0, 0, 0, 0]
    else if (a === Anim.cheer) p = [-2.8 + s(t * 11) * 0.25, -2.8 - s(t * 11) * 0.25, 0.25, -0.25, 0, 0, Math.abs(s(t * 7)) * 0.22, 0, -0.2]
    else if (a === Anim.dance) {
      const b = s(t * 7)
      p = [-1.2 + b * 0.7, -1.2 - b * 0.7, 0.3, -0.3, b * 0.3, -b * 0.3, Math.abs(b) * 0.1, s(t * 3.5) * 0.5, b * 0.12]
    } else if (a === Anim.sit) p = [-0.5, -0.5, 0.1, -0.1, -1.5, -1.5, -0.64, 0, 0]
    else if (a === Band.guitar) p = [-0.95, -0.75 + s(t * 14) * 0.25, -0.35, 0.45, 0.05, -0.05, Math.abs(s(t * 4)) * 0.04, s(t * 2) * 0.2, 0.15 + s(t * 8) * 0.12]
    else if (a === Band.drums) p = [-1.2 + s(t * 13) * 0.45, -1.2 - s(t * 13) * 0.45, -0.15, 0.15, -1.3, -1.3, -0.25, 0, s(t * 6.5) * 0.15]
    else if (a === Band.sing) p = [-0.4 + s(t * 2) * 0.6, -2.0, 0.4, 0.35, s(t * 3) * 0.1, -s(t * 3) * 0.1, Math.abs(s(t * 3)) * 0.04, s(t * 1.2) * 0.35, -0.1]
    else if (a === Band.keys) p = [-1.25 + s(t * 9) * 0.12, -1.25 + s(t * 7 + 1) * 0.12, -0.1, 0.1, 0, 0, 0, 0, 0.2 + s(t * 4) * 0.1]

    else if (a === Anim.sip) p = [0, -1.5 - 0.38 * Math.max(0, s(t * 3.2)), 0.06, 0.62, 0, 0, 0, 0, -0.12 - 0.15 * Math.max(0, s(t * 3.2))]
    else if (a === Anim.ride && pose.hold === 'skateboard') p = [-0.25, -0.25, 0.75 + s(t * 2.3) * 0.12, -0.75 + s(t * 2.3) * 0.12, 0, 0, 0.12 + s(t * 2.3) * 0.015, -1.25, 0.05, 1.05, 0, 0.16]
    else if (a === Anim.ride) p = [-0.68, -0.68, -0.1, 0.1, -0.08, 0.28 + s(t * 2) * 0.05, 0.12, 0, 0]

    const riding = a === Anim.ride
    const ph = pose.phone & 3
    const light = (pose.phone & PhoneBit.light) !== 0
    const free = a === Anim.idle || a === Anim.walk || a === Anim.sit || a === Anim.jump
    if (pose.phone) {
      // The phone takes the right hand, whatever else is going on
      if (ph === PhoneBit.selfie) {
        p[0] = -2.45 + s(t * 2) * 0.06; p[1] = -1.72; p[2] = 0.35; p[3] = -0.12
        p[8] = -0.06; p[9] = -0.16; p[10] = 0.14
      } else if (ph === PhoneBit.shoot) { p[0] = p[1] = -1.62; p[2] = -0.42; p[3] = 0.42; p[8] = 0 }
      else if (ph === PhoneBit.look) { p[1] = -1.2; p[3] = 0.5; p[8] = 0.34 + s(t * 0.9) * 0.03; if (free) { p[0] = -1.05; p[2] = -0.42 } }
      else if (a === Anim.wave) { p[1] = -2.85; p[3] = s(t * 2.6) * 0.5; p[10] = s(t * 2.6) * -0.08 }
      else if (light && free) { p[1] = -1.35; p[3] = -0.05 }
    } else if (pose.hold && !riding && (free || a === Anim.dance)) {
      if (isBlaster(pose.hold)) {
        // Both hands on it, cheek to the sights, following the crosshair up and down
        p[0] = -1.42 - pose.aim; p[1] = -1.5 - pose.aim; p[2] = -0.68; p[3] = 0.2
        p[7] = a === Anim.dance ? p[7] : 0; p[8] = -pose.aim * 0.8 + 0.05; p[9] = -0.1; p[10] = -0.12
      }
      else if (pose.hold === 'skateboard') { p[1] = p[1] * 0.3 - 0.12; p[3] = -0.3 }
      else if (pose.hold === 'scooter') { p[1] = -0.42 + p[1] * 0.1; p[3] = -0.3 }
      else p[1] = -1.1 + p[1] * 0.2
    }
    if (pose.link === 'carrier') { p[0] = p[1] = -0.35; p[2] = -0.2; p[3] = 0.2 }
    else if (pose.link === 'carried') p = [-1.3, -1.3, -0.1, 0.1, -1.1, -1.1, 0, 0, 0]
    else if (pose.link === 'handL') { p[0] = -0.15; p[2] = 0.5 }
    else if (pose.link === 'handR') { p[1] = -0.15; p[3] = -0.5 }
    const since = performance.now() - pose.kick
    if (since < 260) p[1] = -2.6 + (since / 260) * 2.2
    const recoil = Math.max(0, 1 - (performance.now() - pose.shot) / 110)
    const flinch = Math.max(0, 1 - (performance.now() - pose.hit) / 320)
    p[8] -= flinch * 0.35

    const k = 1 - Math.exp(-16 * dt)
    const ease = (cur: number, to: number) => cur + (to - cur) * k
    armL.current.rotation.x = ease(armL.current.rotation.x, p[0])
    armR.current.rotation.x = ease(armR.current.rotation.x, p[1])
    armL.current.rotation.z = ease(armL.current.rotation.z, p[2])
    armR.current.rotation.z = ease(armR.current.rotation.z, p[3])
    legL.current.rotation.x = ease(legL.current.rotation.x, p[4])
    legR.current.rotation.x = ease(legR.current.rotation.x, p[5])
    body.current.position.y = ease(body.current.position.y, p[6])
    body.current.rotation.y = ease(body.current.rotation.y, p[7])
    head.current.rotation.x = ease(head.current.rotation.x, p[8])
    head.current.rotation.y = ease(head.current.rotation.y, p[9] ?? 0)
    head.current.rotation.z = ease(head.current.rotation.z, p[10] ?? 0)
    legL.current.rotation.z = ease(legL.current.rotation.z, p[11] ?? 0)
    legR.current.rotation.z = ease(legR.current.rotation.z, -(p[11] ?? 0))
    // Whatever the arm does, the thing in the hand stays upright
    const aimed = isBlaster(pose.hold) && !pose.phone
    hand.current.rotation.x = -armR.current.rotation.x - (aimed ? pose.aim + recoil * 0.12 : 0) + (a === Anim.sip ? -0.2 - 0.9 * Math.max(0, s(t * 3.2)) : 0)
    hand.current.position.z = 0.02 - (aimed ? recoil * 0.07 : 0)
    body.current.rotation.x = -flinch * 0.16
    // In your own selfie the arm reaches all the way to the lens
    armR.current.scale.set(pose.hidePhone ? 0.72 : 1, pose.hidePhone ? 2.5 : 1, pose.hidePhone ? 0.72 : 1)
    if (pose.hidePhone) armR.current.rotation.set(-1.78, 0, -0.2)
    // A blink every few seconds
    face.current.geometry = (t * 0.31) % 1 > 0.965 ? SHUT : OPEN
    if (item.current) item.current.visible = !pose.phone && !riding
    if (mobile.current) mobile.current.visible = !pose.hidePhone
    if (wheels.current) wheels.current.visible = riding
    peace.current.visible = ph === PhoneBit.selfie
  })

  const limb = (l: keyof typeof geo) => geo[l] && <mesh geometry={geo[l]} material={bakedMat} />
  const x = JOINT.shoulderX * (look.build === 'sturdy' ? 1.1 : look.build === 'slim' ? 0.95 : 1) + (look.outer === 'none' ? 0 : 0.016)
  return (
    <group scale={SIZE[look.height]}>
      {hold && RIDES[hold] && <group ref={wheels} visible={false}><Bake k={hold}><Vehicle item={hold} /></Bake></group>}
      <group ref={body}>
        <group ref={legL} position={[JOINT.hipX, JOINT.hip, 0]}>{limb('legL')}</group>
        <group ref={legR} position={[-JOINT.hipX, JOINT.hip, 0]}>{limb('legR')}</group>
        {limb('torso')}
        {look.back === 'lantern' && <Lantern />}
        {look.back === 'aurora' && <AuroraWings />}
        <group ref={armL} position={[x, JOINT.shoulder, 0]}>
          {limb('armL')}
          <group ref={peace} visible={false} position={[0, JOINT.hand - 0.03, 0]}>
            {[1, -1].map((s) => <mesh key={s} geometry={FINGER} material={skinMat(look.skin)} position={[0.017 * s, -0.035, 0.01]} rotation-z={0.24 * s} />)}
          </group>
        </group>
        <group ref={armR} position={[-x, JOINT.shoulder, 0]}>
          {limb('armR')}
          <group ref={hand} position={[0, JOINT.hand, 0.02]}>
            {hold && <group ref={item} scale={0.9}><HeldItem item={hold} /></group>}
            {phone > 0 && <group ref={mobile} scale={0.8}><Mobile light={(phone & PhoneBit.light) !== 0} /></group>}
          </group>
        </group>
        <group ref={head} position={[0, JOINT.neck, 0]}>
          {limb('head')}
          <mesh ref={face} geometry={OPEN} material={faceOf(look)} />
        </group>
      </group>
    </group>
  )
}
const FINGER = new THREE.CapsuleGeometry(0.0115, 0.05, 3, 8)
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
  r.addColorStop(0.4, 'rgba(190,220,255,.22)')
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
  fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(.8, .9, 1., v * v * .16); }',
})
const rayGeo = new THREE.CylinderGeometry(0.03, 0.75, 3.2, 14, 1, true).translate(0, -1.6, 0).rotateX(-Math.PI / 2)

/** A phone, held upright. The screen faces its owner (-z) and the flash faces away. */
function Mobile({ light }: { light: boolean }) {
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
          <sprite material={glowMat} scale={1} raycast={() => null} renderOrder={6} />
          <mesh geometry={rayGeo} material={rayMat} raycast={() => null} renderOrder={5} />
        </group>
      )}
    </group>
  )
}

/** Wheels on the ground, pointing along +z. */
function Vehicle({ item }: { item: ItemId }) {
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

/** Origin is the grip, +y is up and +z is forward. */
export function HeldItem({ item }: { item: ItemId }) {
  return <Bake k={item}><Thing item={item} /></Bake>
}
function Thing({ item }: { item: ItemId }) {
  switch (item) {
    case 'glowstick': return <Cyl s={[0.06, 0.6, 0.06]} at={[0, 0.25, 0]} c="#5ff0b0" glow={1} />
    case 'snowball': return <Ball s={[0.2, 0.2, 0.2]} at={[0, 0.06, 0]} c="#f4fbff" glow={0.4} />
    case 'cocoa': return <><Cyl s={[0.15, 0.2, 0.15]} at={[0, 0.06, 0]} c="#d4202e" /><Cyl s={[0.13, 0.02, 0.13]} at={[0, 0.17, 0]} c="#5b3622" /><Ball s={[0.07, 0.05, 0.07]} at={[0.02, 0.19, 0]} c="#ffffff" /></>
    case 'sparkler': return <><Cyl s={[0.02, 0.5, 0.02]} at={[0, 0.22, 0]} c="#9aa6b2" /><Live><Spark /></Live></>
    case 'foamHand': return <><Box s={[0.34, 0.36, 0.14]} at={[0, 0.2, 0]} c="#ffb84d" glow={0.25} /><Box s={[0.1, 0.34, 0.12]} at={[0.06, 0.52, 0]} c="#ffb84d" glow={0.25} /></>
    case 'candyCane': return <>{[0, 1, 2, 3, 4].map((i) => <Cyl key={i} s={[0.07, 0.11, 0.07]} at={[0, i * 0.11, 0]} c={i % 2 ? '#f2f5f7' : '#e5383b'} glow={0.2} />)}<Box s={[0.2, 0.07, 0.07]} at={[0.07, 0.52, 0]} c="#e5383b" glow={0.2} /></>
    case 'gift': return <><Box s={[0.3, 0.26, 0.3]} at={[0, 0.16, 0]} c="#2fb58a" /><Box s={[0.07, 0.28, 0.32]} at={[0, 0.16, 0]} c="#ffd166" /><Box s={[0.32, 0.28, 0.07]} at={[0, 0.16, 0]} c="#ffd166" /></>
    case 'guitar': return <Guitar c="#e5383b" />
    case 'gelBlaster': return <Blaster c="#2f6fed" trim="#ffb84d" tank="#5ff0b0" />
    case 'gelRepeater': return <Blaster c="#26463a" trim="#f4f2ec" tank="#8a7bff"><Cyl s={[0.13, 0.22, 0.13]} at={[0, 0.14, 0.46]} rotation-x={Math.PI / 2} c="#f4f2ec" />{[0, 1, 2, 3, 4, 5].map((i) => <Cyl key={i} s={[0.03, 0.34, 0.03]} at={[Math.cos(i * 1.047) * 0.045, 0.14 + Math.sin(i * 1.047) * 0.045, 0.6]} rotation-x={Math.PI / 2} c={['#5ff0b0', '#4fd8e8', '#8a7bff'][i % 3]} glow={0.9} />)}</Blaster>
    case 'gelScatter': return <Blaster c="#eef6fb" trim="#7fb8ff" tank="#cfeeff">{[0.045, -0.045].map((x) => <Cyl key={x} s={[0.085, 0.42, 0.085]} at={[x, 0.145, 0.5]} rotation-x={Math.PI / 2} c="#9fdcff" glow={0.2} />)}<Cone s={[0.26, 0.16, 0.2]} at={[0, 0.145, 0.7]} rotation-x={-Math.PI / 2} c="#f4fbff" /></Blaster>
    case 'gelComet': return <Blaster c="#3a2620" trim="#f2bf2f" tank="#ff7a3d"><Cyl s={[0.24, 0.62, 0.24]} at={[0, 0.2, 0.4]} rotation-x={Math.PI / 2} c="#c83313" />{[0.16, 0.4, 0.68].map((z) => <Cyl key={z} s={[0.27, 0.04, 0.27]} at={[0, 0.2, z]} rotation-x={Math.PI / 2} c="#f2bf2f" />)}<Cyl s={[0.18, 0.02, 0.18]} at={[0, 0.2, 0.715]} rotation-x={Math.PI / 2} c="#ffcf7a" glow={1} /></Blaster>
    // Carried on edge, deck against the leg
    case 'skateboard': return <group rotation-z={Math.PI / 2} position={[0.02, 0.02, 0.05]}><group position-y={-0.12}><Vehicle item={item} /></group></group>
    // Wheeled along by its handlebar
    case 'scooter': return <group position={[0.14, -0.84, -0.32]} scale={0.84}><Vehicle item={item} /></group>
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
