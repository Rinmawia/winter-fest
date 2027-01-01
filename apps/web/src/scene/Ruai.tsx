import { Anim, DEFAULT_LOOK, RUAI_COUNTER as K, RUAI_FIRST, RUAI_FROM, RUAI_MENU, RUAI_PLATE, RUAI_SEATS, RUAI_TABLE as T, RUAI_TABLES, nextBite, sanitizeLook } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useHeld } from '../lib/actions.ts'
import { seat, sitBench } from '../lib/fun.ts'
import { me, newPose } from '../lib/runtime.ts'
import { get, set, useStore } from '../lib/store.ts'
import { useFestFrame } from './Areas.tsx'
import { Avatar } from './Avatar.tsx'
import { Bake, Ball, Box, Cyl, FONT, Many, type Placed, fitText, makeCanvas, useLite } from './prims.tsx'

const RED = '#a3202e'
const GOLD = '#f2c94c'
const WOOD = '#7a4a2a'
const CREAM = '#f7efdf'
const LONG = K.z1 - K.z0
const MID = (K.z0 + K.z1) / 2
/** Where each dish stands along a counter, from its left end as guests see it, after the plates. */
const TRAY = (LONG - 1.3) / RUAI_MENU.length
const trayAt = (i: number) => -LONG / 2 + 1.2 + (i + 0.5) * TRAY

/** Kumthar Ruai: long tables and two food counters in the pit on 2 January. */
export function Ruai() {
  const phase = useStore((s) => s.ruai)
  return phase ? <><Tables />{[-1, 1].map((s) => <Counter key={s} side={s} open={phase === 'open'} />)}</> : null
}

function Tables() {
  const lit = useMemo(() => {
    const flames: Placed[] = []
    const berries: Placed[] = []
    for (const t of RUAI_TABLES) for (const dz of [-3.75, 0, 3.75]) {
      flames.push({ at: [t.x, T.h + 0.27, t.z + dz], s: [0.045, 0.1, 0.045] })
      for (let i = 0; i < 6; i++) berries.push({ at: [t.x + Math.cos(i * 1.05) * 0.17, T.h + 0.07, t.z + dz + Math.sin(i * 1.05) * 0.17], s: [0.06, 0.06, 0.06] })
    }
    return { flames, berries }
  }, [])
  const benches = useMemo(() => ({
    tops: RUAI_SEATS.map((b): Placed => ({ at: [b.x, 0.42, b.z], s: [0.36, 0.06, 1.65] })),
    legs: RUAI_SEATS.flatMap((b) => [-0.62, 0.62].map((dz): Placed => ({ at: [b.x, 0.2, b.z + dz], s: [0.3, 0.4, 0.07] }))),
  }), [])
  return (
    <>
      <Bake>
        {RUAI_TABLES.map((t, i) => (
          <group key={i} position={[t.x, 0, t.z]}>
            <Box s={[T.w, 0.06, T.l]} at={[0, T.h - 0.05, 0]} c={WOOD} />
            {/* The cloth hangs down a little all round, with a runner along the middle */}
            <Box s={[T.w + 0.04, 0.02, T.l + 0.04]} at={[0, T.h - 0.01, 0]} c={CREAM} />
            {[-1, 1].map((k) => <group key={k}>
              <Box s={[0.02, 0.24, T.l + 0.04]} at={[k * (T.w / 2 + 0.02), T.h - 0.12, 0]} c={RED} />
              <Box s={[0.024, 0.03, T.l + 0.05]} at={[k * (T.w / 2 + 0.02), T.h - 0.22, 0]} c={GOLD} glow={0.2} />
              <Box s={[T.w + 0.04, 0.24, 0.02]} at={[0, T.h - 0.12, k * (T.l / 2 + 0.02)]} c={RED} />
              {[-1, 0, 1].map((z) => <Box key={z} s={[0.1, T.h - 0.06, 0.1]} at={[k * 0.6, (T.h - 0.06) / 2, z * (T.l / 2 - 0.4)]} c={WOOD} />)}
            </group>)}
            <Box s={[0.42, 0.008, T.l]} at={[0, T.h + 0.003, 0]} c="#2c6a45" />
            {[-3.75, 0, 3.75].map((dz) => <group key={dz} position={[0, T.h, dz]}>
              <Cyl s={[0.4, 0.05, 0.4]} at={[0, 0.03, 0]} c="#1f5a38" />
              <Cyl s={[0.08, 0.2, 0.08]} at={[0, 0.13, 0]} c="#fff6e4" />
            </group>)}
            {[-1.9, 1.9].map((dz) => <group key={dz} position={[0, T.h, dz]}><Cyl s={[0.15, 0.26, 0.15]} at={[0, 0.13, 0]} c="#bfe0ea" /><Cyl s={[0.17, 0.02, 0.17]} at={[0, 0.27, 0]} c="#e8f4f8" /></group>)}
          </group>
        ))}
      </Bake>
      <Many kind="box" items={benches.tops} c="#9a6338" />
      <Many kind="box" items={benches.legs} c="#6b4426" />
      <Many kind="ball" items={lit.flames} c="#ffc766" glow={1} />
      <Many kind="ball" items={lit.berries} c="#d8263a" glow={0.15} thin={2} />
    </>
  )
}

const COOKS = [
  sanitizeLook({ ...DEFAULT_LOOK, hair: 'bob', lips: 'smile', top: 'turtle', outer: 'none', bottom: 'wide', hat: 'santa', colors: { ...DEFAULT_LOOK.colors, top: '#f4f2ec', bottom: '#7a1c28' } }),
  sanitizeLook({ ...DEFAULT_LOOK, hair: 'short', lips: 'laugh', top: 'turtle', outer: 'none', bottom: 'wide', hat: 'santa', colors: { ...DEFAULT_LOOK.colors, top: '#2c6a45', bottom: '#2a2f38' } }),
]
const DOES = [Anim.idle, Anim.offer, Anim.wave, Anim.idle] as const

/** The dishes under a roof, with the plates at one end. Drawn as if guests came from +z, then turned to face the middle of the pit. */
function Counter({ side, open }: { side: number; open: boolean }) {
  const lite = useLite()
  const steam = useRef<THREE.Group>(null)
  const poses = useMemo(() => COOKS.map(() => newPose(Anim.idle)), [])
  const board = useMemo(() => {
    const { g, tex } = makeCanvas(2048, 200)
    g.fillStyle = RED
    g.fillRect(0, 0, 2048, 200)
    g.strokeStyle = GOLD
    g.lineWidth = 8
    g.strokeRect(12, 12, 2024, 176)
    g.fillStyle = '#fff6dc'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 112px ${FONT}`
    g.fillText('Kumthar Ruai', open ? 1024 : 640, 106)
    if (!open) {
      g.fillStyle = GOLD
      g.font = `700 64px ${FONT}`
      g.fillText(`Food from ${RUAI_FROM - 12} PM`, 1530, 106)
    }
    return tex
  }, [open])
  const cards = useMemo(() => {
    const W = 2048
    const { g, tex } = makeCanvas(W, 72)
    g.fillStyle = CREAM
    g.fillRect(0, 0, W, 72)
    g.fillStyle = '#7a1c28'
    fitText(g, 'Plates', (0.6 / LONG) * W, 38, 150, 60, 34)
    RUAI_MENU.forEach((d, i) => fitText(g, d.name, ((trayAt(i) + LONG / 2) / LONG) * W, 38, (TRAY / LONG) * W - 14, 66, 34))
    return tex
  }, [])
  useEffect(() => () => board.dispose(), [board])
  useEffect(() => () => cards.dispose(), [cards])
  useFestFrame(({ clock }) => {
    const t = clock.elapsedTime
    poses.forEach((p, i) => { p.anim = DOES[Math.floor(t / 3.4 + i * 1.5 + side) % 4 & 3] ?? Anim.idle })
    steam.current?.children.forEach((c, i) => {
      const u = (t * 0.35 + i * 0.27) % 1
      c.position.set(trayAt(i * 2) + Math.sin(t + i) * 0.06, K.h + 0.2 + u * 0.8, 0)
      c.scale.setScalar(0.08 + u * 0.16)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.28 * (1 - u)
    })
  })
  const D = K.half
  return (
    <group position={[side * K.x, 0, MID]} rotation-y={(-side * Math.PI) / 2}>
      <Bake k={open ? 'open' : 'shut'}>
        <Box s={[LONG, K.h - 0.05, D * 2 - 0.1]} at={[0, (K.h - 0.05) / 2, 0]} c={RED} />
        <Box s={[LONG + 0.06, 0.06, D * 2]} at={[0, K.h - 0.03, 0]} c={CREAM} />
        <Box s={[LONG, 0.05, 0.02]} at={[0, 0.3, D - 0.04]} c={GOLD} glow={0.3} />
        {/* The roof stands on posts behind the food, so nothing is between guests and the trays */}
        {[-1, 0, 1].map((k) => <Box key={k} s={[0.12, 3.1, 0.12]} at={[k * (LONG / 2 - 0.1), 1.55, -D + 0.06]} c={WOOD} />)}
        <Box s={[LONG + 0.5, 0.08, D * 2 + 0.5]} at={[0, 3.15, 0.1]} rotation-x={0.06} c="#2c6a45" />
        <Box s={[LONG + 0.52, 0.86, 0.06]} at={[0, 3.3, D + 0.33]} c="#2a1216" />
        {Array.from({ length: 18 }, (_, i) => <Ball key={i} s={[0.1, 0.12, 0.1]} at={[-LONG / 2 + 0.2 + i * ((LONG - 0.4) / 17), 2.8, D + 0.33]} c={['#ffd166', '#ff6b5d', '#7fe0b8'][i % 3]} glow={1} />)}
        {/* Plates in stacks */}
        {[-0.3, 0.3].map((z) => Array.from({ length: 9 }, (_, i) => <Cyl key={`${z}${i}`} s={[0.46, 0.018, 0.46]} at={[-LONG / 2 + 0.6, K.h + 0.012 + i * 0.026, z * 1.4]} c={i % 2 ? '#f4f2ec' : '#dfe3e6'} />))}
        {RUAI_MENU.map((d, i) => {
          const x = trayAt(i)
          const w = TRAY - 0.14
          if (d.kind === 'glass') return <group key={d.name}>{[-1, 0, 1].flatMap((a) => [-1, 0, 1, 2].map((b) => <group key={`${a}${b}`} position={[x + a * 0.21, K.h, b * 0.26 - 0.1]}><Cyl s={[0.12, 0.2, 0.12]} at={[0, 0.1, 0]} c={d.c} glow={0.12} /><Ball s={[0.07, 0.02, 0.07]} at={[0, 0.205, 0]} c="#7fc23a" /></group>))}</group>
          return (
            <group key={d.name} position={[x, K.h, 0]}>
              <Box s={[w, 0.14, 1.3]} at={[0, 0.07, 0]} c="#aab4be" />
              {open ? <>
                <Box s={[w - 0.08, 0.02, 1.22]} at={[0, 0.135, 0]} c={d.c} />
                {Array.from({ length: 12 }, (_, k) => {
                  const at: [number, number, number] = [((k % 3) - 1) * w * 0.27, 0.155, (Math.floor(k / 3) - 1.5) * 0.29]
                  if (d.name === 'Artui chhum') return <Ball key={k} s={[0.13, 0.11, 0.17]} at={at} c={d.c} />
                  return d.kind === 'bowl'
                    ? <Ball key={k} s={[0.27, 0.12, 0.33]} at={at} c={d.name === 'Salad' && k % 3 === 1 ? '#e8503a' : d.name === 'Vawk lu bai' && k % 4 === 1 ? '#5f8f3f' : d.c} />
                    : <Box key={k} s={[0.17, 0.08, 0.13]} at={[at[0], at[1] + 0.02 * (k % 2), at[2]]} rotation-y={k * 1.3} c={d.c} />
                })}
              </> : <><Box s={[w, 0.05, 1.3]} at={[0, 0.17, 0]} c="#d5dce2" /><Box s={[w - 0.14, 0.05, 1.12]} at={[0, 0.21, 0]} c="#e4e9ed" /><Cyl s={[0.08, 0.06, 0.08]} at={[0, 0.26, 0]} c={WOOD} /></>}
            </group>
          )
        })}
      </Bake>
      <mesh position={[0, 3.3, D + 0.365]}><planeGeometry args={[LONG + 0.4, (LONG + 0.4) * (200 / 2048) * 0.78]} /><meshBasicMaterial map={board} toneMapped={false} /></mesh>
      <mesh position={[0, K.h - 0.24, D - 0.02]}><planeGeometry args={[LONG, 0.34]} /><meshBasicMaterial map={cards} toneMapped={false} /></mesh>
      {open && !lite && <group ref={steam}>{[0, 1, 2, 3, 4].map((i) => <mesh key={i}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color="#e6ebef" transparent opacity={0} depthWrite={false} /></mesh>)}</group>}
      {open && COOKS.map((look, i) => <group key={i} position={[i ? 2.4 : -2.2, 0, -D - 0.55]}><Avatar look={look} pose={poses[i]} hold={null} /></group>)}
    </group>
  )
}

type Offer = (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void
export function ruaiOffers(offer: Offer, x: number, z: number) {
  const s = get()
  // At the table the next bite comes before everything else
  if (seat.on) {
    const bite = nextBite(s.players[s.myId]?.plate ?? 0)
    if (seat.on.kind === 'bench' && bite >= 0 && RUAI_SEATS.some((b) => Math.hypot(b.x - x, b.z - z) < 0.9)) {
      offer(x, z, 1, `bite${bite}`, `${RUAI_MENU[bite].name === 'Nimbu tui' ? 'Drink' : 'Eat'} the ${RUAI_MENU[bite].name}`, () => { if (get().hold !== RUAI_PLATE) set({ hold: RUAI_PLATE, armed: false, scope: false }); useHeld() }, me.pos.y + 1.9)
    }
    return
  }
  const side = x < 0 ? -1 : 1
  offer(side * (K.x - K.half), Math.max(K.z0, Math.min(K.z1, z)), 2.8, `ruai${s.ruai}`, s.ruai === 'open' ? 'Kumthar Ruai: fill a plate' : `Kumthar Ruai: food from ${RUAI_FROM - 12} PM`, () => set({ modal: { k: 'ruai' } }), 2)
  RUAI_SEATS.forEach((b, i) => offer(b.x, b.z, 1.5, `bench${RUAI_FIRST + i}`, 'Sit at the table', () => sitBench(RUAI_FIRST + i), 1.6))
}
