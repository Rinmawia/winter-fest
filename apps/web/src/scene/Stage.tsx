import { useFrame } from '@react-three/fiber'
import { Anim, type AvatarLook, CATWALK, HAIR_COLORS, RAMP, SIDE_SCREEN, SKINS, STAGE, TINTS, sanitizeLook } from '@winter-fest/shared'
import { type RefObject, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { ExtrudeGeometry, Shape } from 'three'
import tlangmi from '../assets/tlangmi.svg'
import logo from '../assets/winterfest.svg'
import { OTB_WARN, otbShow } from '../lib/otb.ts'
import { newPose, serverNow } from '../lib/runtime.ts'
import { announce } from '../lib/store.ts'
import { Label } from './Players.tsx'
import { Avatar, Band, Guitar } from './Avatar.tsx'
import { Clay, type P3, blend } from './clay.ts'
import { type Bar, Bake, Ball, Bars, Box, Cyl, Live, Many, Picture, type Placed, bakedMat } from './prims.tsx'
import { OTB_SPOTS } from './otbSpots.ts'

const DECK = '#141824'
const STEEL = '#8b96a8'
const VIOLET = '#a46bff'
const BLUE = '#5aa2ff'

/** The roof is half an ellipse, carried by five ribs. `k` runs from the left foot (0) over the top to the right one. */
const ARCH = { x: 20.8, h: 17.6 }
const RIBS = [-7, -4, -1, 2, 5]
const onArch = (k: number, z: number, thin = 0): P3 => [-Math.cos(k * Math.PI) * (ARCH.x - thin), Math.max(0, Math.sin(k * Math.PI)) ** 0.86 * (ARCH.h - thin), z]

export function Stage() {
  const w = STAGE.x * 2
  const d = STAGE.front - STAGE.back
  const rampLen = RAMP.z1 - RAMP.z0
  const slope = Math.atan2(STAGE.h, rampLen)
  return (
    <group>
      <Bake>
        <Box s={[w, STAGE.h, d]} at={[0, STAGE.h / 2, (STAGE.front + STAGE.back) / 2]} c={DECK} />
        <Box s={[w, 0.08, 0.1]} at={[0, STAGE.h - 0.02, STAGE.front + 0.02]} c={VIOLET} glow={1} />
        <Box s={[w, 0.06, 0.08]} at={[0, STAGE.h - 0.5, STAGE.front + 0.02]} c={BLUE} glow={1} />
        {/* Runway into the pit, then the ramp down to the ground */}
        <Box s={[CATWALK.x * 2, STAGE.h, CATWALK.z1 - CATWALK.z0]} at={[0, STAGE.h / 2, (CATWALK.z0 + CATWALK.z1) / 2]} c="#1c2231" />
        <mesh userData={{ c: '#1c2231', glow: 0 }} geometry={RAMP_GEO} position={[0, 0, RAMP.z0]} rotation-y={-Math.PI / 2}><meshLambertMaterial color="#1c2231" /></mesh>
        {[1, -1].map((s) => (
          <group key={s}>
            <Box s={[0.08, 0.08, CATWALK.z1 - CATWALK.z0]} at={[CATWALK.x * s, STAGE.h, (CATWALK.z0 + CATWALK.z1) / 2]} c={BLUE} glow={1} />
            <Box s={[0.08, 0.08, Math.hypot(rampLen, STAGE.h)]} at={[RAMP.x * s, STAGE.h / 2, (RAMP.z0 + RAMP.z1) / 2]} rotation-x={slope} c={BLUE} glow={1} />
            <Box s={[CATWALK.x - RAMP.x, 0.08, 0.08]} at={[((CATWALK.x + RAMP.x) / 2) * s, STAGE.h, CATWALK.z1]} c={BLUE} glow={1} />
            {/* The small screen on its platform, then the scaffold behind */}
            <Box s={[12.8, 3.4, 4.5]} at={[SIDE_SCREEN.x * s, 1.7, -0.05]} c="#10141f" />
            <Box s={[12.8, 0.08, 0.08]} at={[SIDE_SCREEN.x * s, 3.4, 2.22]} c={VIOLET} glow={1} />
            <group position={[s * SIDE_SCREEN.x, 0, SIDE_SCREEN.z]} rotation-y={-s * SIDE_SCREEN.tilt}>
              <Box s={[SIDE_SCREEN.w + 0.4, SIDE_SCREEN.h + 0.4, 0.3]} at={[0, SIDE_SCREEN.y, -0.2]} c="#080b12" />
              {[-1, 1].map((dir) => <Box key={dir} s={[0.3, 1.6, 0.3]} at={[dir * (SIDE_SCREEN.w / 2 - 0.4), 3.9, -0.2]} c={STEEL} />)}
            </group>
            <Box s={[14.4, 3.6, 4]} at={[26 * s, 1.8, -4.8]} c="#10141f" />
            {/* Light bars up the towers */}
            {[4.4, 6.4, 8.4, 10.4, 12.4].map((y) => <Box key={y} s={[1.7, 0.14, 0.12]} at={[32.6 * s, y, -2.2]} c="#c07bff" glow={1} />)}
            {/* Crowd barrier */}
            <Box s={[14, 0.07, 0.07]} at={[11.4 * s, 1.1, 6.4]} c={STEEL} />
            <Box s={[14, 0.05, 0.05]} at={[11.4 * s, 0.25, 6.4]} c={STEEL} />
            {Array.from({ length: 36 }, (_, i) => <Box key={i} s={[0.035, 0.85, 0.035]} at={[(4.6 + i * 0.39) * s, 0.68, 6.4]} c={STEEL} />)}
          </group>
        ))}
        <Box s={[30.4, 12, 1.2]} at={[0, 6, -6.2]} c="#080b12" />
        <Box s={[22, 14.5, 1.2]} at={[0, 7.25, -6.15]} c="#080b12" />
      </Bake>
      <Roof />
      <Speakers />
      <Performers />
    </group>
  )
}

const RAMP_GEO = (() => {
  const s = new Shape()
  s.moveTo(0, 0)
  s.lineTo(RAMP.z1 - RAMP.z0, 0)
  s.lineTo(0, STAGE.h)
  s.closePath()
  return new ExtrudeGeometry(s, { depth: RAMP.x * 2, bevelEnabled: false }).translate(0, 0, -RAMP.x)
})()

function Roof() {
  const { bars, lamps, blinders, skin } = useMemo(() => {
    const bars: Bar[] = []
    const N = 16
    for (const z of RIBS) {
      for (let i = 0; i < N; i++) {
        const a = i / N
        const b = (i + 1) / N
        const t = z === 5 ? 0.13 : 0.1
        bars.push([onArch(a, z), onArch(b, z), t], [onArch(a, z, 1), onArch(b, z, 1), t], [onArch(a, z, i % 2 ? 1 : 0), onArch(b, z, i % 2 ? 0 : 1), 0.06], [onArch(b, z), onArch(b, z, 1), 0.06])
      }
    }
    for (let i = 0; i <= N; i++) for (let r = 0; r < RIBS.length - 1; r++) {
      bars.push([onArch(i / N, RIBS[r]), onArch(i / N, RIBS[r + 1]), 0.08])
      if (i < N) bars.push([onArch(i / N, RIBS[r]), onArch((i + 1) / N, RIBS[r + 1]), 0.045])
    }
    // Scaffold towers either side, and the light towers in the pit
    const tower = (x: number, z: number, w: number, d: number, h: number) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bars.push([[x + (sx * w) / 2, 0, z + (sz * d) / 2], [x + (sx * w) / 2, h, z + (sz * d) / 2], 0.11])
      for (let y = 2; y <= h; y += 2) {
        const c: P3[] = [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]]
        c.forEach((p, i) => bars.push([p, c[(i + 1) % 4], 0.07]))
        bars.push([[x - w / 2, y - 2, z + d / 2], [x + w / 2, y, z + d / 2], 0.045])
      }
    }
    for (const s of [1, -1]) {
      tower(32.6 * s, -4.4, 1.9, 4, 14)
      tower(19.4 * s, -4.4, 1.3, 4, 12)
      tower(32.4 * s, 22, 0.9, 0.9, 10)
    }
    const lamps: Placed[] = []
    const blinders: Placed[] = []
    for (const z of [-4, -1, 2, 5]) for (let i = 2; i <= 14; i += 2) {
      const [x, y] = onArch(i / 16 + (z % 2 ? 0 : 0.03), z, 1.5)
      lamps.push({ at: [x, y, z], s: [0.85, 0.16, 0.42], c: ['#8fb4ff', '#ffffff', '#b89bff'][(i / 2 + z + 8) % 3] })
    }
    for (const k of [0.24, 0.38, 0.5, 0.62, 0.76]) {
      const [x, y] = onArch(k, 5, 1.6)
      for (const dx of [-0.24, 0.24]) for (const dy of [-0.24, 0.24]) blinders.push({ at: [x + dx, y + dy, 5.1], s: [0.34, 0.34, 0.16], c: '#fff0b8' })
    }
    // Cloth over the ribs, lit violet from inside
    const skin = new Clay()
    skin.surf(36, 5, (u, v) => onArch(u, -7.2 + v * 12.4, -0.12), (x, y) => blend('#151338', '#5a35c0', Math.max(0, 0.55 - Math.abs(x) / 40) * Math.min(1, y / 14)), false, { glow: 0.35 })
    return { bars, lamps, blinders, skin: skin.build()! }
  }, [])
  return (
    <>
      <Bars items={bars} c={STEEL} />
      <mesh geometry={skin} material={bakedMat} />
      <Many kind="box" items={lamps} c="#ffffff" glow={1} />
      <Many kind="ball" items={blinders} c="#fff0b8" glow={1} />
      <Picture url={logo} w={9.2} h={6.9} at={[0, 20.4, 5.2]} halo="#c83313" />
      {[1, -1].map((s) => <Banner key={s} at={[32.4 * s, 5.8, 22.5]} />)}
    </>
  )
}
function Banner({ at }: { at: P3 }) {
  return (
    <group position={at}>
      <mesh position-z={0.02}><planeGeometry args={[2.7, 6.4]} /><meshBasicMaterial color="#0f372e" side={2} /></mesh>
      <Picture url={logo} w={2.3} h={1.73} at={[0, 1.7, 0.06]} />
      <Picture url={tlangmi} w={1.8} h={1.03} at={[0, -1.9, 0.06]} />
    </group>
  )
}

function Speakers() {
  const boxes: Placed[] = []
  const cones: Placed[] = []
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      boxes.push({ at: [16.6 * s, STAGE.h + 0.65 + i * 1.32, 2.3], s: [1.9, 1.26, 1.8] })
      cones.push({ at: [16.6 * s, STAGE.h + 0.65 + i * 1.32, 3.22], s: [0.9, 0.9, 0.12] })
    }
    // Line arrays hanging in the towers
    for (let i = 0; i < 9; i++) boxes.push({ at: [(19.4 + i * 0.02) * s, 11.4 - i * 0.62, -2.1 + i * i * 0.008], s: [1.2, 0.54, 0.9] })
  }
  return <><Many kind="box" items={boxes} c="#0c1018" /><Many kind="ball" items={cones} c="#39465a" /></>
}

const L = (v: Partial<AvatarLook>) => sanitizeLook(v)
const BAND: { at: [number, number, number]; ry?: number; anim: number; look: AvatarLook; kit: 'mic' | 'guitar' | 'bass' | 'drums' | 'keys' }[] = [
  { at: [0, 0, 2.2], anim: Band.sing, kit: 'mic', look: L({ skin: SKINS[2], hair: 'wolf', brows: 'bold', eyes: 'cat', lips: 'sing', top: 'sequin', outer: 'leather', bottom: 'baggy', shoes: 'platform', glasses: 'cat', neck: 'ice', ears: 'flakes', colors: { hair: HAIR_COLORS[0], top: TINTS[14], outer: TINTS[0], bottom: TINTS[0], shoes: TINTS[0], glasses: TINTS[0] } }) },
  { at: [-5.6, 0, 1.2], ry: 0.25, anim: Band.guitar, kit: 'guitar', look: L({ skin: SKINS[0], hair: 'messy', eyes: 'sleepy', lips: 'smirk', top: 'tank', outer: 'zip', bottom: 'wide', shoes: 'high', neck: 'chain', ears: 'hoops', colors: { hair: HAIR_COLORS[10], top: TINTS[0], outer: TINTS[18], bottom: TINTS[9], shoes: TINTS[0], neck: '#d5dae2' } }) },
  { at: [5.6, 0, 1.2], ry: -0.25, anim: Band.guitar, kit: 'bass', look: L({ skin: SKINS[5], hair: 'braids', eyes: 'lashes', lips: 'calm', top: 'turtle', outer: 'varsity', bottom: 'tartan', legs: 'knee', shoes: 'knee', hat: 'beanie', colors: { hair: HAIR_COLORS[0], top: TINTS[3], outer: TINTS[11], bottom: TINTS[14], legs: TINTS[0], shoes: TINTS[0], hat: TINTS[14] } }) },
  { at: [0, 0.6, -2.6], anim: Band.drums, kit: 'drums', look: L({ skin: SKINS[3], hair: 'curls', eyes: 'round', lips: 'grin', top: 'tee', bottom: 'shorts', legs: 'socks', shoes: 'sneaker', hat: 'phones', colors: { hair: HAIR_COLORS[2], top: TINTS[14], bottom: TINTS[0], legs: TINTS[3], shoes: TINTS[3], hat: TINTS[0] } }) },
  { at: [-10.4, 0, -1.6], ry: 0.4, anim: Band.keys, kit: 'keys', look: L({ skin: SKINS[1], hair: 'buns', eyes: 'smile', lips: 'smile', top: 'shoulder', bottom: 'mini', legs: 'warmers', shoes: 'platform', colors: { hair: HAIR_COLORS[8], top: TINTS[3], bottom: TINTS[1], legs: TINTS[4], shoes: TINTS[0] } }) },
]

/** OTB, the boy band, as they stand in their debut photo, left to right. */
const OTB_FACE = { brows: 'straight', eyes: 'hooded', lips: 'line', beard: 'none', head: 'oval', tall: 12, wide: 10 } as const
const OTB: { name: string; look: AvatarLook }[] = [
  { name: '.KARMA', look: L({ ...OTB_FACE, skin: SKINS[3], hair: 'wolf', eyes: 'narrow', top: 'tank', outer: 'bomber', bottom: 'cargo', shoes: 'chunky', neck: 'chain', ears: 'studs', colors: { hair: HAIR_COLORS[2], top: TINTS[0], outer: TINTS[11], bottom: TINTS[0], shoes: TINTS[0], neck: '#d5dae2' } }) },
  { name: '.AYEDEN', look: L({ ...OTB_FACE, skin: SKINS[4], hair: 'messy', top: 'tee', outer: 'bomber', bottom: 'wide', shoes: 'sneaker', colors: { hair: HAIR_COLORS[0], top: TINTS[3], outer: TINTS[12], bottom: TINTS[1], shoes: TINTS[3] } }) },
  { name: '.LEON', look: L({ ...OTB_FACE, skin: SKINS[2], hair: 'curtain', lips: 'calm', glasses: 'square', top: 'tee', outer: 'overshirt', bottom: 'slim', shoes: 'high', colors: { hair: HAIR_COLORS[0], top: TINTS[3], outer: TINTS[14], bottom: TINTS[0], shoes: TINTS[3], glasses: TINTS[0] } }) },
  { name: "JAY'S", look: L({ ...OTB_FACE, skin: SKINS[2], hair: 'part', eyes: 'kind', top: 'tee', outer: 'leather', bottom: 'baggy', shoes: 'chunky', colors: { hair: HAIR_COLORS[1], top: TINTS[3], outer: TINTS[1], bottom: TINTS[0], shoes: TINTS[0] } }) },
  { name: '.TONY', look: L({ ...OTB_FACE, skin: SKINS[3], hair: 'curtain', top: 'tee', outer: 'overshirt', bottom: 'cargo', shoes: 'work', ears: 'studs', colors: { hair: HAIR_COLORS[2], top: TINTS[3], outer: TINTS[11], bottom: TINTS[12], shoes: TINTS[0] } }) },
]

/** Takes the stage from the band while OTB dance, and tells everyone it is coming. */
function useOtb(band: RefObject<THREE.Group | null>, otb: RefObject<THREE.Group | null>, poses: ReturnType<typeof newPose>[]) {
  const told = useRef(new Set<string>())
  useFrame(() => {
    const now = serverNow()
    const { start, live } = otbShow(now)
    if (band.current) band.current.visible = !live
    if (otb.current) otb.current.visible = live
    for (const p of poses) p.danceAt = start
    const tell = (key: string, text: string) => {
      if (told.current.has(key)) return
      told.current.add(key)
      announce(text)
    }
    if (live) { if (now - start < 3000) tell(`${start}live`, 'OTB is live on stage!') }
    else for (const s of OTB_WARN) { const left = (start - now) / 1000; if (left <= s && left > s - 2) tell(`${start}${s}`, `OTB will perform in ${s} seconds. Head to the stage!`) }
  })
}

function Performers() {
  const band = useRef<THREE.Group>(null)
  const otb = useRef<THREE.Group>(null)
  const poses = useMemo(() => OTB.map(() => newPose(Anim.otb)), [])
  useOtb(band, otb, poses)
  return (
    <group position-y={STAGE.h}>
      <group ref={otb} visible={false}>
        {OTB.map((m, i) => (
          <group key={m.name} position={[OTB_SPOTS[i].x, 0, OTB_SPOTS[i].z]}>
            <Avatar look={m.look} pose={poses[i]} hold={null} />
            <Label text={m.name} y={2.35} />
          </group>
        ))}
      </group>
      <group ref={band}>
      <Bake>
      <Box s={[4.6, 0.6, 3.6]} at={[0, 0.3, -2.5]} c="#26354d" />
      {[-2.6, 2.6].map((x) => <Box key={x} s={[1.2, 0.5, 0.7]} at={[x, 0.25, 3.2]} rotation-x={-0.5} c="#10161f" />)}
      <Box s={[1.5, 1.3, 0.8]} at={[-6.4, 0.65, -1.2]} c="#10161f" />
      <Box s={[1.5, 1.3, 0.8]} at={[6.6, 0.65, -1.2]} c="#10161f" />
      </Bake>
      {BAND.map((b, i) => <Performer key={i} {...b} />)}
      </group>
    </group>
  )
}

function Performer({ at, ry = 0, anim, look, kit }: (typeof BAND)[number]) {
  const pose = useMemo(() => newPose(anim), [anim])
  return (
    <group position={at} rotation-y={ry}>
      <Avatar look={look} pose={pose} hold={null} />
      <Bake>
      {kit === 'mic' && (<><Cyl s={[0.05, 1.4, 0.05]} at={[0, 0.7, 0.43]} c={STEEL} /><Cyl s={[0.5, 0.05, 0.5]} at={[0, 0.03, 0.5]} c={STEEL} /><Ball s={[0.13, 0.13, 0.13]} at={[0, 1.42, 0.4]} c="#9aa6b2" /></>)}
      {(kit === 'guitar' || kit === 'bass') && <group position={[-0.06, 0.92, 0.27]} rotation-z={-1.15}><Guitar c={kit === 'guitar' ? '#e5383b' : '#38a3ff'} /></group>}
      {kit === 'drums' && <Drums />}
      {kit === 'keys' && (<><Box s={[1.7, 0.12, 0.5]} at={[0, 0.98, 0.55]} c="#10161f" /><Box s={[1.55, 0.05, 0.28]} at={[0, 1.06, 0.48]} c="#eef4f7" /><Box s={[0.08, 0.95, 0.3]} at={[0.7, 0.48, 0.55]} c={STEEL} /><Box s={[0.08, 0.95, 0.3]} at={[-0.7, 0.48, 0.55]} c={STEEL} /></>)}
      </Bake>
    </group>
  )
}

function Drums() {
  const cymbals = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    cymbals.current.children.forEach((c, i) => { c.rotation.x = 0.2 + Math.sin(clock.elapsedTime * 13 + i * 2) * 0.08 })
  })
  return (
    <group position-z={0.75}>
      <Cyl s={[1, 0.6, 1]} at={[0, 0.5, 0.25]} rotation-x={Math.PI / 2} c="#e5383b" />
      <Cyl s={[0.9, 0.02, 0.9]} at={[0, 0.5, 0.56]} rotation-x={Math.PI / 2} c="#eef4f7" />
      {[[-0.32, 1.1, 0.2], [0.32, 1.1, 0.2], [-0.75, 0.75, -0.2], [0.8, 0.7, -0.2]].map((p, i) => <Cyl key={i} s={[0.5, 0.32, 0.5]} at={p as [number, number, number]} c="#c2272f" />)}
      <Live><group ref={cymbals}>
        {[[-1, 1.5, 0.2], [1, 1.5, 0.2]].map((p, i) => <Cyl key={i} s={[0.8, 0.03, 0.8]} at={p as [number, number, number]} c="#ffd166" glow={0.3} />)}
      </group></Live>
      {[-1, 1].map((x) => <Cyl key={x} s={[0.05, 1.5, 0.05]} at={[x, 0.75, 0.2]} c={STEEL} />)}
      <Cyl s={[0.5, 0.5, 0.5]} at={[0, 0.25, -0.75]} c="#10161f" />
    </group>
  )
}
