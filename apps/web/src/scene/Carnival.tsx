import { useFrame } from '@react-three/fiber'
import {
  BOOTH_HALF, BOUNCE, CARNIVAL, CARNIVAL_GAMES, COASTER, FERRIS, GAME_BOOTHS, KIDS, MONKEY, SHOPS, SHOP_COUNTERS, SLIDE, SWINGS, TRACK,
  ferrisCabin, ferrisNext, trackAt, trainAt,
} from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { boardCoaster, boardFerris, monkeyBars, seat, slideDown, swingOn } from '../lib/fun.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, toast } from '../lib/store.ts'
import { Bake, Ball, Box, Cone, Cyl, Sign } from './prims.tsx'
import type { Offer } from './Park.tsx'

const BULBS = ['#ffd166', '#ff6b5d', '#ffe9c2', '#7fe0b8', '#8fd6ff']

/** What you can walk up to at the carnival. */
export function carnivalOffers(offer: Offer, x: number, z: number) {
  if (x > CARNIVAL.x1 + 2 || seat.on) return
  GAME_BOOTHS.forEach((b, i) => {
    const g = CARNIVAL_GAMES[i]
    offer(b.x, b.z + BOOTH_HALF.z + 1.2, 3, `cg${i}`, `Play ${g.name}`, () => set({ modal: { k: 'carnival', game: g.id } }))
  })
  SHOP_COUNTERS.forEach((c) => offer(c.x, c.z, 2.6, c.id, `Open the ${c.name.toLowerCase()}`, () => set({ modal: { k: 'counter', shop: c.id } })))
  offer(FERRIS.board.x, FERRIS.board.z, 3, 'ferris', 'Ride the ferris wheel', () => {
    if (boardFerris()) return
    const ms = ferrisNext(serverNow()).ms
    toast(`The next cabin is ${Math.max(1, Math.ceil((ms > 0 ? ms : ms + FERRIS.periodMs / FERRIS.cabins) / 1000))}s away`)
  })
  offer(COASTER.station.x, COASTER.station.z, 3.5, 'coaster', 'Ride the roller coaster', () => {
    if (boardCoaster()) return
    const t = trainAt(serverNow())
    toast(t.moving ? `The train is out. Back in ${Math.ceil((t.leaveIn - COASTER.dwellMs) / 1000)}s` : 'The train is leaving, catch the next one')
  })
  SWINGS.seats.forEach((sz, i) => offer(SWINGS.x - 0.6, sz, 1.5, `swing${i}`, 'Swing', () => swingOn(i)))
  offer(SLIDE.ladder.x + 0.6, SLIDE.ladder.z, 1.8, 'slide', 'Go down the slide', slideDown)
  offer(MONKEY.x0 - 0.6, MONKEY.z, 1.8, 'monkey', 'Cross the monkey bars', monkeyBars)
}

export function Carnival() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[(CARNIVAL.x0 + CARNIVAL.x1) / 2, 0.003, (CARNIVAL.z0 + CARNIVAL.z1) / 2]}><planeGeometry args={[CARNIVAL.x1 - CARNIVAL.x0, CARNIVAL.z1 - CARNIVAL.z0]} /><meshLambertMaterial color="#b9c3cf" /></mesh>
      {/* Kids area gets a soft floor */}
      <mesh rotation-x={-Math.PI / 2} position={[(KIDS.x0 + KIDS.x1) / 2, 0.006, (KIDS.z0 + KIDS.z1) / 2]}><planeGeometry args={[KIDS.x1 - KIDS.x0, KIDS.z1 - KIDS.z0]} /><meshLambertMaterial color="#6fb38f" /></mesh>
      <Bake k="carnival">
        {GAME_BOOTHS.map((b, i) => <group key={i} position={[b.x, 0, b.z]}><GameBooth c={CARNIVAL_GAMES[i].color} i={i} /></group>)}
        <ShopHouse />
        <Kids />
        <Station />
        <Lights />
      </Bake>
      {GAME_BOOTHS.map((b, i) => <Sign key={i} text={CARNIVAL_GAMES[i].name} sub="Win prizes and pets" w={5} h={1.25} bg={CARNIVAL_GAMES[i].color} fg="#1b1c20" at={[b.x, 4.6, b.z + BOOTH_HALF.z + 0.15]} />)}
      {SHOP_COUNTERS.map((c) => <Sign key={c.id} text={c.name} sub={c.id === 'pets' ? 'Friends that follow you' : 'Matching things for two'} w={4.6} h={1.2} bg={c.id === 'pets' ? '#2f8f5f' : '#c8417a'} fg="#ffffff" at={[SHOPS.x0 - 0.06, 4.3, c.z]} ry={-Math.PI / 2} />)}
      <Sign text="Roller coaster" sub="Couples ride side by side" w={5} h={1.2} bg="#2c6fa8" fg="#ffffff" at={[COASTER.station.x, 4.4, COASTER.station.z + 3.4]} ry={0} />
      <Sign text="Ferris wheel" sub="One full turn" w={4} h={1.1} bg="#8a3b6b" fg="#ffffff" at={[FERRIS.board.x + 1.2, 3.2, FERRIS.board.z + 3]} ry={Math.PI / 2} />
      <Sign text="Kids play area" w={4.4} h={1} bg="#2f8f5f" fg="#ffffff" at={[KIDS.x0 - 0.2, 2.2, (KIDS.z0 + KIDS.z1) / 2]} ry={-Math.PI / 2} />
      <Ferris />
      <Coaster />
    </group>
  )
}

/** A striped tent with the counter open to the south. */
function GameBooth({ c, i }: { c: string; i: number }) {
  const { x: hx, z: hz } = BOOTH_HALF
  return (
    <>
      <Box s={[hx * 2, 3.2, 0.15]} at={[0, 1.6, -hz]} c="#f6f4ee" />
      {[-hx, hx].map((x) => <Box key={x} s={[0.15, 3.2, hz * 2]} at={[x, 1.6, 0]} c="#f6f4ee" />)}
      {Array.from({ length: 8 }, (_, k) => <Box key={k} s={[hx / 4, 0.9, hz * 2 + 0.4]} at={[-hx + hx / 8 + (k * hx) / 4, 3.55, 0.2]} rotation-x={0} c={k % 2 ? c : '#f6f4ee'} />)}
      {Array.from({ length: 8 }, (_, k) => <Cone key={k} s={[hx / 4, 0.4, 0.2]} at={[-hx + hx / 8 + (k * hx) / 4, 2.9, hz + 0.4]} rotation-z={Math.PI} c={k % 2 ? c : '#f6f4ee'} />)}
      <Box s={[hx * 2, 1, 0.5]} at={[0, 0.5, hz - 0.3]} c="#8a5a3a" />
      {/* Prizes on the back shelf */}
      <Box s={[hx * 2 - 0.4, 0.08, 0.6]} at={[0, 1.9, -hz + 0.45]} c="#8a5a3a" />
      {Array.from({ length: 6 }, (_, k) => <Ball key={k} s={[0.45, 0.5, 0.4]} at={[-hx + 0.8 + k * 1.2, 2.2, -hz + 0.45]} c={BULBS[(k + i) % BULBS.length]} />)}
      {/* What the game is, at a glance */}
      {i === 0 && Array.from({ length: 9 }, (_, k) => <Cyl key={k} s={[0.14, 0.4, 0.14]} at={[-1 + (k % 3), 1.2, -1 + Math.floor(k / 3) * 0.5]} c="#5fd38f" glow={0.3} />)}
      {i === 1 && Array.from({ length: 5 }, (_, k) => <Ball key={k} s={[0.35, 0.3, 0.4]} at={[-2 + k, 1.25, -0.8]} c="#ffd166" />)}
      {i === 2 && Array.from({ length: 12 }, (_, k) => <Ball key={k} s={[0.34, 0.42, 0.34]} at={[-2.2 + (k % 6) * 0.88, 1.7 + Math.floor(k / 6) * 0.6, -hz + 0.2]} c={BULBS[k % BULBS.length]} />)}
      {i === 3 && <group position={[0, 0, -0.8]}><Box s={[0.3, 2.8, 0.3]} at={[0, 1.4, 0]} c="#c83313" /><Ball s={[0.45, 0.45, 0.45]} at={[0, 2.9, 0]} c="#f2bf2f" glow={0.5} /><Box s={[0.8, 0.3, 0.8]} at={[0, 0.15, 0.5]} c="#3a3f48" /></group>}
    </>
  )
}

function ShopHouse() {
  const w = SHOPS.x1 - SHOPS.x0
  const d = SHOPS.z1 - SHOPS.z0
  const cx = (SHOPS.x0 + SHOPS.x1) / 2
  const cz = (SHOPS.z0 + SHOPS.z1) / 2
  return (
    <group position={[cx, 0, cz]}>
      <Box s={[w, 5, d]} at={[0, 2.5, 0]} c="#e8d9bd" />
      <Box s={[w + 0.6, 0.5, d + 0.6]} at={[0, 5.2, 0]} c="#8a3b6b" />
      {[-1, 1].map((s) => <Box key={s} s={[w + 0.6, 0.2, d / 2 + 0.6]} at={[0, 6.1, s * d * 0.25]} rotation-x={s * 0.45} c="#c8417a" />)}
      {SHOP_COUNTERS.map((c) => (
        <group key={c.id} position={[SHOPS.x0 - cx, 0, c.z - cz]}>
          <Box s={[0.1, 2.4, 4]} at={[-0.02, 1.9, 0]} c="#2a1d2a" glow={0.1} />
          <Box s={[1, 1.05, 4.2]} at={[-0.5, 0.52, 0]} c={c.id === 'pets' ? '#2f8f5f' : '#c8417a'} />
          {Array.from({ length: 6 }, (_, k) => <Box key={k} s={[1.2, 0.3, 0.7]} at={[-0.6, 3.25, -1.75 + k * 0.7]} rotation-z={-0.3} c={k % 2 ? '#f6f4ee' : c.id === 'pets' ? '#2f8f5f' : '#c8417a'} />)}
        </group>
      ))}
    </group>
  )
}

function Kids() {
  const { x0, x1, z0, z1 } = KIDS
  const [castle, ...tramps] = BOUNCE
  return (
    <>
      {/* Fence on three sides, open to the west */}
      {[[(x0 + x1) / 2, z0, x1 - x0, 0.1], [(x0 + x1) / 2, z1, x1 - x0, 0.1], [x1, (z0 + z1) / 2, 0.1, z1 - z0]].map(([x, z, w, d], i) => <group key={i}><Box s={[w, 0.1, d]} at={[x, 0.85, z]} c="#ffd166" /><Box s={[w, 0.1, d]} at={[x, 0.4, z]} c="#ff8f3d" /></group>)}
      {Array.from({ length: 9 }, (_, k) => <Cyl key={k} s={[0.1, 0.95, 0.1]} at={[x0 + (k * (x1 - x0)) / 8, 0.47, z0]} c="#5fd3ff" />)}
      {Array.from({ length: 9 }, (_, k) => <Cyl key={`b${k}`} s={[0.1, 0.95, 0.1]} at={[x0 + (k * (x1 - x0)) / 8, 0.47, z1]} c="#5fd3ff" />)}
      {/* Swings */}
      {[SWINGS.seats[0] - 1.4, SWINGS.seats[2] + 1.4].map((z) => [-0.9, 0.9].map((dx) => <Cyl key={`${z}${dx}`} s={[0.1, 3, 0.1]} at={[SWINGS.x + dx * 0.5, 1.4, z]} rotation-x={0} rotation-z={dx * 0.3} c="#c83313" />))}
      <Cyl s={[0.12, SWINGS.seats[2] - SWINGS.seats[0] + 2.8, 0.12]} at={[SWINGS.x, SWINGS.y, (SWINGS.seats[0] + SWINGS.seats[2]) / 2]} rotation-x={Math.PI / 2} c="#c83313" />
      {SWINGS.seats.map((z) => <group key={z}>{[-0.22, 0.22].map((dz) => <Cyl key={dz} s={[0.02, SWINGS.len, 0.02]} at={[SWINGS.x, SWINGS.y - SWINGS.len / 2, z + dz]} c="#9aa6b2" />)}<Box s={[0.4, 0.05, 0.5]} at={[SWINGS.x, SWINGS.y - SWINGS.len, z]} c="#2c6fa8" /></group>)}
      {/* Slide tower, ladder on the east, chute down to the west */}
      <group position={[SLIDE.top.x, 0, SLIDE.top.z]}>
        {[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].map(([x, z]) => <Cyl key={`${x}${z}`} s={[0.14, 3.4, 0.14]} at={[x, 1.7, z]} c="#ffd166" />)}
        <Box s={[1.8, 0.12, 1.8]} at={[0, SLIDE.top.y, 0]} c="#2c6fa8" />
        <Cone s={[2.6, 1.2, 2.6]} at={[0, 3.9, 0]} rotation-y={Math.PI / 4} c="#c83313" />
      </group>
      {Array.from({ length: 6 }, (_, k) => <Box key={k} s={[0.06, 0.06, 0.8]} at={[SLIDE.ladder.x, 0.4 + k * 0.4, SLIDE.ladder.z]} c="#9aa6b2" />)}
      {[-0.4, 0.4].map((dz) => <Cyl key={dz} s={[0.06, 2.8, 0.06]} at={[SLIDE.ladder.x, 1.3, SLIDE.ladder.z + dz]} c="#9aa6b2" />)}
      {(() => {
        const len = Math.hypot(SLIDE.top.x - 0.9 - SLIDE.bottom.x, SLIDE.top.y)
        const a = Math.atan2(SLIDE.top.y, SLIDE.top.x - 0.9 - SLIDE.bottom.x)
        const mx = (SLIDE.top.x - 0.9 + SLIDE.bottom.x) / 2
        return <group position={[mx, SLIDE.top.y / 2 + 0.05, SLIDE.top.z]} rotation-z={-a}><Box s={[len, 0.08, 0.8]} c="#ff8f3d" /><Box s={[len, 0.3, 0.06]} at={[0, 0.15, 0.4]} c="#ff5d8f" /><Box s={[len, 0.3, 0.06]} at={[0, 0.15, -0.4]} c="#ff5d8f" /></group>
      })()}
      {/* Monkey bars */}
      {[MONKEY.x0, MONKEY.x1].map((x) => [-0.55, 0.55].map((dz) => <Cyl key={`${x}${dz}`} s={[0.1, MONKEY.y + 0.1, 0.1]} at={[x, MONKEY.y / 2, MONKEY.z + dz]} c="#2f8f5f" />))}
      {[-0.55, 0.55].map((dz) => <Cyl key={dz} s={[0.07, MONKEY.x1 - MONKEY.x0, 0.07]} at={[(MONKEY.x0 + MONKEY.x1) / 2, MONKEY.y, MONKEY.z + dz]} rotation-z={Math.PI / 2} c="#2f8f5f" />)}
      {Array.from({ length: 11 }, (_, k) => <Cyl key={k} s={[0.05, 1.1, 0.05]} at={[MONKEY.x0 + ((k + 0.5) * (MONKEY.x1 - MONKEY.x0)) / 11, MONKEY.y, MONKEY.z]} rotation-x={Math.PI / 2} c="#ffd166" />)}
      {/* Bouncy castle and trampolines */}
      <group position={[castle.x, 0, castle.z]}>
        <Cyl s={[castle.r * 2, 0.5, castle.r * 2]} at={[0, 0.25, 0]} c="#ff5d8f" />
        {Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return <Cyl key={k} s={[0.7, 1.8, 0.7]} at={[Math.cos(a) * castle.r, 0.9, Math.sin(a) * castle.r]} c={k % 2 ? '#5fd3ff' : '#ffd166'} /> })}
        {Array.from({ length: 4 }, (_, k) => { const a = (k / 4) * Math.PI * 2 + 0.4; return <group key={k}><Cyl s={[0.9, 2.6, 0.9]} at={[Math.cos(a) * castle.r, 1.3, Math.sin(a) * castle.r]} c="#c8417a" /><Cone s={[1.1, 0.9, 1.1]} at={[Math.cos(a) * castle.r, 3, Math.sin(a) * castle.r]} c="#ffd166" /></group> })}
      </group>
      {tramps.map((t, i) => <group key={i} position={[t.x, 0, t.z]}><Cyl s={[t.r * 2, 0.08, t.r * 2]} at={[0, 0.45, 0]} c="#1b1c20" /><Cyl s={[t.r * 2 + 0.25, 0.12, t.r * 2 + 0.25]} at={[0, 0.42, 0]} c="#2c6fa8" />{Array.from({ length: 4 }, (_, k) => <Cyl key={k} s={[0.06, 0.45, 0.06]} at={[Math.cos(k * 1.57) * t.r, 0.22, Math.sin(k * 1.57) * t.r]} c="#9aa6b2" />)}</group>)}
    </>
  )
}

function Station() {
  return (
    <group position={[COASTER.station.x, 0, COASTER.station.z]}>
      <Box s={[12, 0.6, 2.2]} at={[0, 0.3, 0]} c="#8d9cae" />
      {[-5.6, 5.6].map((x) => [-0.9, 2.6].map((z) => <Cyl key={`${x}${z}`} s={[0.2, 4, 0.2]} at={[x, 2, z]} c="#2c6fa8" />))}
      <Box s={[12.6, 0.3, 4.4]} at={[0, 4.1, 0.9]} c="#2c6fa8" />
    </group>
  )
}

/** Strings of bulbs across the games and down the middle. */
function Lights() {
  const out: React.ReactNode[] = []
  const line = (a: [number, number, number], b: [number, number, number], n: number, sag: number, key: string) => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      out.push(<Ball key={`${key}${i}`} s={[0.2, 0.2, 0.2]} at={[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]} c={BULBS[i % BULBS.length]} glow={1} />)
    }
  }
  const poles = [-150, -140, -130, -118, -108].map((x) => [x, 4.5] as const)
  poles.forEach(([x, z], i) => {
    out.push(<Cyl key={`p${i}`} s={[0.14, 5.5, 0.14]} at={[x, 2.75, z]} c="#2b2f36" />)
    if (poles[i + 1]) line([x, 5.4, z], [poles[i + 1][0], 5.4, z], 14, 0.8, `l${i}`)
    out.push(<Cyl key={`q${i}`} s={[0.14, 5.5, 0.14]} at={[x, 2.75, 50.5]} c="#2b2f36" />)
    line([x, 5.4, z], [x, 5.4, 50.5], 40, 1.2, `m${i}`)
  })
  return <>{out}</>
}

/** The wheel itself turns, and each cabin hangs straight down from its pin. */
function Ferris() {
  const wheel = useRef<THREE.Group>(null!)
  const cabins = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    const now = serverNow()
    wheel.current.rotation.x = -((now % FERRIS.periodMs) / FERRIS.periodMs) * Math.PI * 2
    for (let i = 0; i < FERRIS.cabins; i++) {
      const g = cabins.current[i]
      if (!g) continue
      const [x, y, z] = ferrisCabin(i, now)
      g.position.set(x, y, z)
      g.rotation.z = Math.sin(now / 900 + i) * 0.03
    }
  })
  const spokes = Array.from({ length: FERRIS.cabins }, (_, i) => (i / FERRIS.cabins) * Math.PI * 2)
  return (
    <group>
      <group position={[FERRIS.x, 0, FERRIS.z]}>
        <Bake k="ferrisLegs">
          {[-1, 1].map((s) => [-1, 1].map((k) => {
            const len = Math.hypot(6.5, FERRIS.y)
            return <Cyl key={`${s}${k}`} s={[0.45, len, 0.45]} at={[s * 2.2, FERRIS.y / 2, k * 3.25]} rotation-x={k * Math.atan2(6.5, FERRIS.y)} c="#e8eef5" />
          }))}
          <Cyl s={[0.5, 5, 0.5]} at={[0, FERRIS.y, 0]} rotation-z={Math.PI / 2} c="#9aa6b2" />
          <Box s={[5.4, 0.5, 3]} at={[3.2, 0.25, 0]} c="#8d9cae" />
        </Bake>
      </group>
      <group ref={wheel} position={[FERRIS.x, FERRIS.y, FERRIS.z]}>
        <Bake k="ferrisWheel">
          {[-0.9, 0.9].map((x) => <group key={x}>
            {spokes.map((a, i) => <Cyl key={i} s={[0.12, FERRIS.r, 0.12]} at={[x, Math.sin(a) * FERRIS.r * 0.5, Math.cos(a) * FERRIS.r * 0.5]} rotation-x={-a + Math.PI / 2} c="#e8eef5" />)}
            {spokes.map((a, i) => {
              const b = a + Math.PI / FERRIS.cabins
              const chord = 2 * FERRIS.r * Math.sin(Math.PI / FERRIS.cabins)
              return <Cyl key={`r${i}`} s={[0.22, chord, 0.22]} at={[x, Math.sin(b) * FERRIS.r * 0.99, Math.cos(b) * FERRIS.r * 0.99]} rotation-x={-b} c="#8a3b6b" />
            })}
            {Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return <Ball key={`b${i}`} s={[0.24, 0.24, 0.24]} at={[x * 1.1, Math.sin(a) * (FERRIS.r + 0.2), Math.cos(a) * (FERRIS.r + 0.2)]} c={BULBS[i % BULBS.length]} glow={1} /> })}
          </group>)}
          {spokes.map((a, i) => <Cyl key={`x${i}`} s={[0.1, 2, 0.1]} at={[0, Math.sin(a) * FERRIS.r, Math.cos(a) * FERRIS.r]} rotation-z={Math.PI / 2} c="#9aa6b2" />)}
        </Bake>
      </group>
      {spokes.map((_, i) => (
        <group key={i} ref={(g) => { cabins.current[i] = g }}>
          <Bake k="cabin">
            <Cyl s={[0.08, 0.5, 0.08]} at={[0, -0.25, 0]} c="#9aa6b2" />
            <Box s={[1.7, 0.12, 1.5]} at={[0, -0.55, 0]} c={['#c83313', '#2c6fa8', '#f2bf2f', '#2f8f5f'][i % 4]} />
            <Box s={[1.6, 0.9, 1.4]} at={[0, -2, 0]} c={['#c83313', '#2c6fa8', '#f2bf2f', '#2f8f5f'][i % 4]} />
            <Box s={[1.5, 0.12, 1.3]} at={[0, -2.5, 0]} c="#2b2f36" />
            {[[-0.75, -0.65], [0.75, -0.65], [-0.75, 0.65], [0.75, 0.65]].map(([x, z]) => <Cyl key={`${x}${z}`} s={[0.05, 1.4, 0.05]} at={[x, -1.25, z]} c="#e8eef5" />)}
            <Box s={[1.2, 0.08, 0.4]} at={[0.35, -2.1, 0]} c="#8a5a3a" />
          </Bake>
        </group>
      ))}
    </group>
  )
}

/** Rails, supports and the train, which goes round on server time. */
function Coaster() {
  const { rails, supports } = useMemo(() => {
    const n = TRACK.pts.length
    const side = (k: number) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i < n; i += 4) {
        const a = TRACK.pts[i]
        const b = TRACK.pts[(i + 1) % n]
        const ry = Math.atan2(b[0] - a[0], b[2] - a[2])
        pts.push(new THREE.Vector3(a[0] + Math.cos(ry) * k, a[1], a[2] - Math.sin(ry) * k))
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), pts.length * 2, 0.09, 6, true)
    }
    const supports: { x: number; y: number; z: number }[] = []
    for (let i = 0; i < n; i += 18) {
      const p = TRACK.pts[i]
      if (p[1] > 1.4) supports.push({ x: p[0], y: p[1], z: p[2] })
    }
    return { rails: [side(0.5), side(-0.5), side(0).translate(0, -0.18, 0)], supports }
  }, [])
  const cars = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    const t = trainAt(serverNow())
    for (let n = 0; n < COASTER.cars; n++) {
      const g = cars.current[n]
      if (!g) continue
      const { p, ry, pitch } = trackAt(t.d - n * COASTER.carGap)
      g.position.set(p[0], p[1], p[2])
      g.rotation.set(0, ry, 0)
      g.children[0].rotation.x = -pitch
    }
  })
  return (
    <group>
      {rails.map((g, i) => <mesh key={i} geometry={g}><meshLambertMaterial color={i === 2 ? '#8a3b6b' : '#e8eef5'} /></mesh>)}
      <Bake k="coasterLegs">
        {supports.map((s, i) => <Cyl key={i} s={[0.22, s.y, 0.22]} at={[s.x, s.y / 2, s.z]} c="#c83313" />)}
      </Bake>
      {Array.from({ length: COASTER.cars }, (_, n) => (
        <group key={n} ref={(g) => { cars.current[n] = g }}>
          <group>
            <Bake k={`car${n === 0 ? 'Front' : ''}`}>
              <Box s={[1.3, 0.5, 2.2]} at={[0, 0.25, 0]} c="#2c6fa8" />
              <Box s={[1.3, 0.6, 0.12]} at={[0, 0.6, -1.05]} c="#2c6fa8" />
              <Box s={[1.1, 0.12, 0.7]} at={[0, 0.3, 0]} c="#1b1c20" />
              {[-0.55, 0.55].map((x) => <Box key={x} s={[0.1, 0.3, 2.1]} at={[x, 0.62, 0]} c="#f2bf2f" />)}
              {n === 0 && <Cone s={[1.2, 0.8, 0.6]} at={[0, 0.45, 1.3]} rotation-x={Math.PI / 2} c="#c83313" />}
              {[[-0.5, 0.8], [0.5, 0.8], [-0.5, -0.8], [0.5, -0.8]].map(([x, z]) => <Cyl key={`${x}${z}`} s={[0.2, 0.15, 0.2]} at={[x, -0.05, z]} rotation-z={Math.PI / 2} c="#1b1c20" />)}
            </Bake>
          </group>
        </group>
      ))}
    </group>
  )
}
