import { useFrame } from '@react-three/fiber'
import {
  BOOTH_HALF, BOUNCE, CARNIVAL, CARNIVAL_GAMES, CAROUSEL, COASTER, COASTER_PADS, FERRIS, FERRIS_DECK, FERRIS_PADS, GAME_BOOTHS, HILL, KIDS, MONKEY, PAD_SPOT, SHOPS, SHOP_COUNTERS, SLIDE, STATION_DECK, SWINGS, TRACK,
  Anim, ferrisCabin, ferrisNext, padAt, trackAt, trainAt,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { boardCoaster, boardFerris, inQueue, joinQueue, leaveQueue, queue, monkeyBars, rideCarousel, seat, slideDown, swingOn } from '../lib/fun.ts'
import { sky } from '../lib/sky.ts'
import { cam, ents, me, serverNow } from '../lib/runtime.ts'
import { set, toast, useStore } from '../lib/store.ts'
import { Bake, Ball, Bars, Box, Cone, Cyl, FONT, Live, Sign, glowDot, makeCanvas, useLite } from './prims.tsx'
import type { Offer, V3 } from './Park.tsx'
import { useFestFrame } from './Areas.tsx'
import { Jointed } from './jointed.tsx'
import { type Shaft, shafts } from './shafts.ts'

const BULBS = ['#ffd166', '#ff6b5d', '#ffe9c2', '#7fe0b8', '#8fd6ff']

/** What you can walk up to at the carnival. */
export function carnivalOffers(offer: Offer, x: number, z: number) {
  if (x > CARNIVAL.x1 + 2 || seat.on) return
  GAME_BOOTHS.forEach((b, i) => {
    const g = CARNIVAL_GAMES[i]
    offer(b.x, b.z + BOOTH_HALF.z + 1.2, 3, `cg${i}`, `Play ${g.name}`, () => set({ modal: { k: 'carnival', game: g.id } }), HILL + 2.6)
  })
  SHOP_COUNTERS.forEach((c) => offer(c.x, c.z, 2.6, c.id, `Open the ${c.name.toLowerCase()}`, () => set({ modal: { k: 'counter', shop: c.id } })))
  // On a duo pad: say yes to ride, then you board together the moment the cabin or the train is in
  const fp = padAt(FERRIS_PADS, x, z, 'z')
  const cp = padAt(COASTER_PADS, x, z, 'x')
  if (fp) {
    const ms = ferrisNext(serverNow()).ms
    const secs = Math.max(0, Math.ceil((ms > 0 ? ms : ms + FERRIS.periodMs / FERRIS.cabins) / 1000))
    const q = { kind: 'ferris', pad: fp.pad, spot: fp.spot } as const
    if (inQueue(q)) offer(x, z, 0.1, `fpad${fp.pad}q`, `You are in. Next cabin in ${secs}s. Leave the queue`, leaveQueue)
    else offer(x, z, 0.1, `fpad${fp.pad}`, `Ride the ferris wheel? Next cabin in ${secs}s`, () => joinQueue(q))
  } else if (cp) {
    const t = trainAt(serverNow())
    const q = { kind: 'coaster', pad: cp.pad, spot: cp.spot } as const
    const when = t.moving ? `Train back in ${Math.ceil((t.leaveIn - COASTER.dwellMs) / 1000)}s` : `Departs in ${Math.ceil(t.leaveIn / 1000)}s`
    if (inQueue(q)) offer(x, z, 0.1, `cpad${cp.pad}q`, `You are in. ${when}. Leave the queue`, leaveQueue)
    else offer(x, z, 0.1, `cpad${cp.pad}`, `Ride the roller coaster? ${when}`, () => (t.moving || t.leaveIn < 1500 ? joinQueue(q) : boardCoaster(cp.pad, cp.spot)))
  } else {
    offer(FERRIS.board.x, FERRIS.board.z, 3.2, 'ferris', 'Step on a duo pad to ride the ferris wheel', () => toast('Stand on one of the two pads. Couples share a pad and ride together.'))
    offer(COASTER.station.x, COASTER.station.z, 4, 'coaster', 'Step on a duo pad to ride the coaster', () => toast('Stand on a pad by a car. Two on one pad sit side by side.'))
  }
  SWINGS.seats.forEach((sz, i) => offer(SWINGS.x - 0.6, sz, 1.5, `swing${i}`, 'Swing', () => swingOn(i), HILL + 1.7))
  offer(SLIDE.ladder.x + 0.6, SLIDE.ladder.z, 1.8, 'slide', 'Go down the slide', slideDown, HILL + 2.2)
  offer(MONKEY.x0 - 0.6, MONKEY.z, 1.8, 'monkey', 'Cross the monkey bars', monkeyBars, HILL + 2.7)
  // The carousel from anywhere round its edge: you get the nearest free horse
  const dc = Math.hypot(x - CAROUSEL.x, z - CAROUSEL.z)
  if (dc < CAROUSEL.r + 2.2) {
    const k = Math.max(0.01, dc)
    offer(CAROUSEL.x + ((x - CAROUSEL.x) / k) * (CAROUSEL.r + 0.4), CAROUSEL.z + ((z - CAROUSEL.z) / k) * (CAROUSEL.r + 0.4), 2.4, 'carousel', 'Ride the carousel', rideCarousel, HILL + 2.2)
  }
}

/** Boards whoever said yes on a pad as soon as their ride is in. Off the pad, out of the queue. */
function AutoBoard() {
  useFrame(() => {
    const q = queue.on
    if (!q) return
    if (seat.on) { queue.on = null; return }
    const at = padAt(q.kind === 'ferris' ? FERRIS_PADS : COASTER_PADS, me.pos.x, me.pos.z, q.kind === 'ferris' ? 'z' : 'x')
    if (!at || at.pad !== q.pad) { queue.on = null; return }
    if (q.kind === 'ferris' && Math.abs(ferrisNext(serverNow()).ms) < 1200 && boardFerris(q.pad, at.spot)) queue.on = null
    if (q.kind === 'coaster') { const t = trainAt(serverNow()); if (!t.moving && t.leaveIn > 1500 && boardCoaster(q.pad, at.spot)) queue.on = null }
  })
  return null
}

/** The little name boards by each thing to play on, each on two posts. */
const POSTS: React.ComponentProps<typeof Sign>[] = [
  { text: 'Ferris wheel', sub: 'Stand on a heart pad to board', w: 4, h: 1.1, bg: '#8a3b6b', fg: '#ffffff', at: [FERRIS.board.x + 1.2, 2.4, FERRIS.board.z + 3], ry: Math.PI / 2 },
  { text: 'Kids play area', w: 4.4, h: 1, bg: '#2f8f5f', fg: '#ffffff', at: [KIDS.x0 - 0.6, 2.2, (KIDS.z0 + KIDS.z1) / 2], ry: -Math.PI / 2 },
  { text: 'Swings', w: 1.6, h: 0.45, bg: '#c83313', fg: '#ffffff', at: [SWINGS.x - 1.6, 1.5, SWINGS.seats[0] - 1.6], ry: -Math.PI / 2 },
  { text: 'Slide', w: 1.4, h: 0.45, bg: '#2c6fa8', fg: '#ffffff', at: [SLIDE.bottom.x + 1.2, 1.5, SLIDE.top.z - 1.2], ry: -Math.PI / 2 },
  { text: 'Monkey bars', w: 2, h: 0.45, bg: '#2f8f5f', fg: '#ffffff', at: [MONKEY.x0 - 1.3, 1.5, MONKEY.z - 1], ry: -Math.PI / 2 },
  { text: 'Bouncy castle', w: 2.4, h: 0.5, bg: '#c8417a', fg: '#ffffff', at: [BOUNCE[0].x - BOUNCE[0].r - 0.8, 1.5, BOUNCE[0].z], ry: -Math.PI / 2 },
  { text: 'Trampolines', w: 2.2, h: 0.45, bg: '#2c6fa8', fg: '#ffffff', at: [BOUNCE[2].x - 1.9, 1.5, (BOUNCE[1].z + BOUNCE[2].z) / 2], ry: -Math.PI / 2 },
  { text: 'Super bounce!', w: 2.4, h: 0.5, bg: '#ffd166', fg: '#3a1b4a', at: [BOUNCE[1].x, 1.7, BOUNCE[1].z + BOUNCE[1].r + 0.7] },
]

export function Carnival() {
  const lite = useLite()
  const beams = useStore((s) => s.scene.beams)
  return (
    <group position-y={HILL}>
      <AutoBoard />
      <Pads />
      <Carousel />
      <Swings />
      <Wires />
      {!lite && <><Glows />{beams && <Beams />}<Haze /></>}
      <Departures />
      <mesh rotation-x={-Math.PI / 2} position={[(CARNIVAL.x0 + CARNIVAL.x1) / 2, 0.003, (CARNIVAL.z0 + CARNIVAL.z1) / 2]}><planeGeometry args={[CARNIVAL.x1 - CARNIVAL.x0, CARNIVAL.z1 - CARNIVAL.z0]} /><meshLambertMaterial color="#b9c3cf" /></mesh>
      {/* Kids area gets a soft floor */}
      <mesh rotation-x={-Math.PI / 2} position={[(KIDS.x0 + KIDS.x1) / 2, 0.006, (KIDS.z0 + KIDS.z1) / 2]}><planeGeometry args={[KIDS.x1 - KIDS.x0, KIDS.z1 - KIDS.z0]} /><meshLambertMaterial color="#6fb38f" /></mesh>
      <Bake k="carnival">
        {GAME_BOOTHS.map((b, i) => <group key={i} position={[b.x, 0, b.z]}><GameBooth c={CARNIVAL_GAMES[i].color} i={i} /></group>)}
        <ShopHouse />
        <Kids />
        <Station />
        <Lights />
        <NeonSign />
      </Bake>
      {GAME_BOOTHS.map((b, i) => <Sign key={i} text={CARNIVAL_GAMES[i].name} sub="Win prizes and pets" w={5} h={1.25} bg={CARNIVAL_GAMES[i].color} fg="#1b1c20" at={[b.x, 4.6, b.z + BOOTH_HALF.z + 0.15]} />)}
      {SHOP_COUNTERS.map((c) => <Sign key={c.id} text={c.name} sub={c.id === 'pets' ? 'Friends that follow you' : 'Matching things for two'} w={4.6} h={1.2} bg={c.id === 'pets' ? '#2f8f5f' : '#c8417a'} fg="#ffffff" at={[SHOPS.x0 - 0.06, 4.3, c.z]} ry={-Math.PI / 2} />)}
      {[0, Math.PI].map((r) => <Sign key={r} text="Carousel" sub="Walk up and hop on a horse" w={3.6} h={0.95} bg="#c8417a" fg="#ffffff" at={[CAROUSEL.x + Math.sin(r) * (CAROUSEL.r + 0.56), 6.25, CAROUSEL.z + Math.cos(r) * (CAROUSEL.r + 0.56)]} ry={r} />)}
      <Sign text="Roller coaster" sub="Couples ride side by side" w={5} h={1.2} bg="#2c6fa8" fg="#ffffff" at={[COASTER.station.x, 4.4, COASTER.station.z + 3.4]} ry={0} />
      {POSTS.map((p) => <Sign key={p.text} {...p} />)}
      <Bake k="carnivalPosts">
        {POSTS.map((p) => <Post key={p.text} {...p} />)}
        {GAME_BOOTHS.map((b, i) => <SignPosts key={`p${i}`} at={[b.x, 4.6, b.z + BOOTH_HALF.z + 0.15]} w={5} />)}
        {SHOP_COUNTERS.map((c) => <SignPosts key={`s${c.id}`} at={[SHOPS.x0 - 0.06, 4.3, c.z]} ry={-Math.PI / 2} w={4.6} />)}
        {[0, Math.PI].map((r) => <SignPosts key={`c${r}`} at={[CAROUSEL.x + Math.sin(r) * (CAROUSEL.r + 0.56), 6.25, CAROUSEL.z + Math.cos(r) * (CAROUSEL.r + 0.56)]} ry={r} w={3.6} />)}
        <SignPosts at={[COASTER.station.x, 4.4, COASTER.station.z + 3.4]} w={5} />
      </Bake>
      <Ferris />
      <Coaster />
    </group>
  )
}

/** Two thin poles from the ground to an overhead sign, so it never floats. */
function SignPosts({ at, ry = 0, w }: { at: V3; ry?: number; w: number }) {
  const [, y] = at
  const leg = Math.max(0.3, y - 0.35)
  return (
    <group position={at} rotation-y={ry}>
      <Cyl s={[0.09, leg, 0.09]} at={[-w / 2 + 0.35, -(y + 0.35) / 2, -0.06]} c="#2b2f36" />
      <Cyl s={[0.09, leg, 0.09]} at={[w / 2 - 0.35, -(y + 0.35) / 2, -0.06]} c="#2b2f36" />
    </group>
  )
}

/** Two posts down to the ground for a sign, and a back so it does not vanish from behind. */
function Post({ at, w, h, ry = 0 }: React.ComponentProps<typeof Sign>) {
  const cos = Math.cos(ry)
  const sin = Math.sin(ry)
  const low = at[1] - h / 2
  return (
    <>
      <Box s={[w + 0.12, h + 0.12, 0.06]} at={[at[0] - sin * 0.04, at[1], at[2] - cos * 0.04]} rotation-y={ry} c="#2b2f36" />
      {[-1, 1].map((k) => <Cyl key={k} s={[0.09, at[1] + h / 2, 0.09]} at={[at[0] + cos * k * (w / 2 - 0.12) - sin * 0.09, (at[1] + h / 2) / 2, at[2] - sin * k * (w / 2 - 0.12) - cos * 0.09]} c="#2b2f36" />)}
      <Box s={[w * 0.3, 0.05, 0.05]} at={[at[0] - sin * 0.09, low - 0.3, at[2] - cos * 0.09]} rotation-y={ry} c="#2b2f36" />
    </>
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
        return <group position={[mx, SLIDE.top.y / 2 + 0.05, SLIDE.top.z]} rotation-z={a}><Box s={[len, 0.08, 0.8]} c="#ff8f3d" /><Box s={[len, 0.3, 0.06]} at={[0, 0.15, 0.4]} c="#ff5d8f" /><Box s={[len, 0.3, 0.06]} at={[0, 0.15, -0.4]} c="#ff5d8f" /></group>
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
      {tramps.map((t, i) => <group key={i} position={[t.x, 0, t.z]}><Cyl s={[t.r * 2, 0.08, t.r * 2]} at={[0, 0.45, 0]} c={t.super ? '#3a1b4a' : '#1b1c20'} /><Cyl s={[t.r * 2 + 0.25, 0.12, t.r * 2 + 0.25]} at={[0, 0.42, 0]} c={t.super ? '#ffd166' : '#2c6fa8'} glow={t.super ? 0.7 : 0} />{t.super && <Cyl s={[0.5, 0.1, 0.5]} at={[0, 0.5, 0]} c="#ff5dc8" glow={1} />}{Array.from({ length: 4 }, (_, k) => <Cyl key={k} s={[0.06, 0.45, 0.06]} at={[Math.cos(k * 1.57) * t.r, 0.22, Math.sin(k * 1.57) * t.r]} c="#9aa6b2" />)}</group>)}
    </>
  )
}

function Station() {
  const d = STATION_DECK
  return (
    <>
      <group position={[(d.x0 + d.x1) / 2, 0, (d.z0 + d.z1) / 2]}>
        <Box s={[d.x1 - d.x0, d.top, d.z1 - d.z0]} at={[0, d.top / 2, 0]} c="#8d9cae" />
        <Box s={[d.x1 - d.x0, 0.06, 0.2]} at={[0, d.top + 0.01, (d.z1 - d.z0) / 2 - 0.1]} c="#f2bf2f" glow={0.6} />
      </group>
      <group position={[COASTER.station.x, 0, COASTER.station.z]}>
        {[-6.2, 6.2].map((x) => [-0.9, 3.2].map((z) => <Cyl key={`${x}${z}`} s={[0.2, 4.4, 0.2]} at={[x, 2.2, z]} c="#2c6fa8" />))}
        {/* Posts that carry the departures board over the platform */}
        {[-2.3, 2.3].map((x) => <Cyl key={`bp${x}`} s={[0.12, 2.1, 0.12]} at={[x, 5.45, -0.9]} c="#2b2f36" />)}
        <Box s={[5, 1.6, 0.14]} at={[0, 6.85, -0.9]} c="#1b1c20" />
        <Box s={[13.2, 0.3, 4.8]} at={[0, 4.3, 1.1]} c="#2c6fa8" />
        {Array.from({ length: 12 }, (_, k) => <Cone key={k} s={[1.1, 0.5, 0.3]} at={[-6 + k * 1.1, 3.95, -1.25]} rotation-z={Math.PI} c={k % 2 ? '#ffffff' : '#c83313'} />)}
        {Array.from({ length: 26 }, (_, k) => <Ball key={`b${k}`} s={[0.16, 0.16, 0.16]} at={[-6.5 + k * 0.52, 4.1, -1.3]} c={BULBS[k % BULBS.length]} glow={1} />)}
      </group>
    </>
  )
}

/**
 * The departures board over the coaster platform: how long until the train leaves while it waits,
 * and how long until the next ride while it is out on the track. One face each way.
 */
function Departures() {
  const { g, tex } = useMemo(() => makeCanvas(512, 160), [])
  const last = useRef('')
  useFestFrame(() => {
    const t = trainAt(serverNow())
    const secs = Math.max(0, Math.ceil((t.moving ? t.leaveIn - COASTER.dwellMs : t.leaveIn) / 1000))
    const head = t.moving ? `Next ride in ${secs}s` : secs <= 3 ? 'Departing now' : `Departs in ${secs}s`
    const sub = t.moving ? 'The train is out on the track' : 'Board on a pad by a car'
    const k = `${head}|${sub}`
    if (k === last.current) return
    last.current = k
    g.fillStyle = '#101317'
    g.fillRect(0, 0, 512, 160)
    g.fillStyle = t.moving ? '#5fd3ff' : secs <= 3 ? '#ff5d6b' : '#ffd166'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `800 64px ${FONT}`
    g.fillText(head, 256, 66)
    g.fillStyle = '#c9d3de'
    g.font = `600 28px ${FONT}`
    g.fillText(sub, 256, 128)
    tex.needsUpdate = true
  }, true)
  const at = (side: 1 | -1) => [COASTER.station.x, 6.85, COASTER.station.z - 0.9 + side * 0.08] as V3
  return (
    <>
      {([1, -1] as const).map((s) => (
        <mesh key={s} position={at(s)} rotation-y={s > 0 ? 0 : Math.PI}>
          <planeGeometry args={[4.8, 1.5]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
}

/** Duo pads at the ferris wheel and the station: a heart for each half, lit when someone stands on it. */
function Pads() {
  const spots = useMemo(() => [
    ...FERRIS_PADS.flatMap((p) => [-1, 1].map((k) => ({ x: p.x, z: p.z + k * PAD_SPOT, y: FERRIS_DECK.top }))),
    ...COASTER_PADS.flatMap((p) => [-1, 1].map((k) => ({ x: p.x + k * PAD_SPOT, z: p.z, y: STATION_DECK.top }))),
  ], [])
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  useFestFrame(() => {
    const who = [me.pos, ...[...ents.values()].map((e) => e.pos)]
    spots.forEach((p, i) => {
      const m = mats.current[i]
      if (!m) return
      const on = who.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.4 && Math.abs(q.y - HILL - p.y) < 1)
      m.color.set(on ? '#ff5d8f' : '#ffd1dc')
      m.opacity = on ? 1 : 0.55
    })
  }, true)
  return (
    <>
      <Bake k="pads">
        {FERRIS_PADS.map((p, i) => <group key={i} position={[p.x, FERRIS_DECK.top, p.z]}><Box s={[1.1, 0.06, PAD_SPOT * 4 + 0.1]} at={[0, 0.03, 0]} c="#8a3b6b" /><Box s={[1.14, 0.04, 0.06]} at={[0, 0.05, 0]} c="#ffd166" glow={1} /></group>)}
        {COASTER_PADS.map((p, i) => <group key={i} position={[p.x, STATION_DECK.top, p.z]}><Box s={[PAD_SPOT * 4 + 0.1, 0.06, 1.1]} at={[0, 0.03, 0]} c="#2c6fa8" /><Box s={[0.06, 0.04, 1.14]} at={[0, 0.05, 0]} c="#ffd166" glow={1} /></group>)}
        <group position={[(FERRIS_DECK.x0 + FERRIS_DECK.x1) / 2, 0, (FERRIS_DECK.z0 + FERRIS_DECK.z1) / 2]}><Box s={[FERRIS_DECK.x1 - FERRIS_DECK.x0, FERRIS_DECK.top, FERRIS_DECK.z1 - FERRIS_DECK.z0]} at={[0, FERRIS_DECK.top / 2, 0]} c="#8d9cae" /></group>
      </Bake>
      {spots.map((p, i) => <mesh key={i} position={[p.x, p.y + 0.075, p.z]} rotation-x={-Math.PI / 2}><shapeGeometry args={[HEART]} /><meshBasicMaterial ref={(m) => { mats.current[i] = m }} color="#ffd1dc" transparent opacity={0.55} toneMapped={false} /></mesh>)}
    </>
  )
}
const HEART = (() => {
  const h = new THREE.Shape()
  const k = 0.022
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * Math.PI * 2
    const x = 16 * Math.sin(t) ** 3 * k
    const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k
    if (i) h.lineTo(x, -y)
    else h.moveTo(x, -y)
  }
  return h
})()

/** Horses on poles under a striped roof, going round and bobbing. */
function Carousel() {
  const spin = useRef<THREE.Group>(null!)
  const horses = useRef<(THREE.Group | null)[]>([])
  const N = CAROUSEL.horses
  useFestFrame(() => {
    const t = serverNow()
    spin.current.rotation.y = ((t % CAROUSEL.periodMs) / CAROUSEL.periodMs) * Math.PI * 2
    horses.current.forEach((h, i) => { if (h) h.position.y = 1.05 + Math.sin(t / 520 + i * 1.3) * 0.28 })
  }, true)
  const R = CAROUSEL.r
  return (
    <group position={[CAROUSEL.x, 0, CAROUSEL.z]}>
      <Bake k="carouselBase">
        <Cyl s={[R * 2 + 0.4, 0.3, R * 2 + 0.4]} at={[0, 0.15, 0]} c="#f2e6c8" />
        <Cyl s={[0.9, 5.6, 0.9]} at={[0, 3.1, 0]} c="#ffd166" />
        <Cone s={[R * 2 + 1, 1.8, R * 2 + 1]} at={[0, 6.7, 0]} c="#c8417a" />
        <Ball s={[0.5, 0.5, 0.5]} at={[0, 7.75, 0]} c="#ffd166" glow={1} />
        <Cyl s={[R * 2 + 1, 0.5, R * 2 + 1]} at={[0, 5.6, 0]} c="#fff3cf" />
        {Array.from({ length: 40 }, (_, k) => { const a = (k / 40) * Math.PI * 2; return <Ball key={k} s={[0.16, 0.16, 0.16]} at={[Math.cos(a) * (R + 0.55), 5.6, Math.sin(a) * (R + 0.55)]} c={BULBS[k % BULBS.length]} glow={1} /> })}
        {Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * Math.PI * 2; return <Cone key={`s${k}`} s={[1.7, 0.6, 0.2]} at={[Math.cos(a) * (R + 0.4), 5.1, Math.sin(a) * (R + 0.4)]} rotation-y={-a + Math.PI / 2} rotation-z={Math.PI} c={k % 2 ? '#ffffff' : '#c8417a'} /> })}
      </Bake>
      <group ref={spin}><Jointed k="horses" middle={[0, 2.5, 0]} reach={R + 3}>
        <Live><Cyl s={[R * 2, 0.12, R * 2]} at={[0, 0.36, 0]} c="#8a3b6b" /></Live>
        {Array.from({ length: N }, (_, i) => {
          const a = (i / N) * Math.PI * 2
          const r = i % 2 ? R * 0.62 : R * 0.86
          return (
            <group key={i} position={[Math.cos(a) * r, 0, Math.sin(a) * r]} rotation-y={Math.PI - a}>
              <Cyl s={[0.06, 5.2, 0.06]} at={[0, 3, 0]} c="#ffe9a8" glow={0.3} />
              <group ref={(g) => { horses.current[i] = g }}>
                <Horse c={['#f6f4ee', '#2a2a30', '#d9b98a'][i % 3]} mane={['#ff8fb0', '#ffd166', '#8fd6ff'][i % 3]} />
              </group>
            </group>
          )
        })}
      </Jointed></group>
    </group>
  )
}

/** A galloping carousel horse, facing +z, with a saddle on top at y 0.24. */
function Horse({ c, mane }: { c: string; mane: string }) {
  const hoof = '#f2bf2f'
  const muzzle = c === '#2a2a30' ? '#4a4a52' : '#fff3e4'
  return (
    <>
      <Ball s={[0.42, 0.46, 1.05]} at={[0, 0, 0]} c={c} />
      <Ball s={[0.38, 0.42, 0.42]} at={[0, 0.05, 0.33]} c={c} />
      <Cyl s={[0.22, 0.62, 0.26]} at={[0, 0.36, 0.5]} rotation-x={0.55} c={c} />
      <Ball s={[0.25, 0.27, 0.5]} at={[0, 0.64, 0.72]} rotation-x={0.5} c={c} />
      <Ball s={[0.21, 0.19, 0.23]} at={[0, 0.52, 0.93]} c={muzzle} />
      {[1, -1].map((k) => <group key={k}>
        <Ball s={[0.06, 0.07, 0.04]} at={[0.11 * k, 0.69, 0.8]} c="#15131a" />
        <Cone s={[0.08, 0.17, 0.06]} at={[0.07 * k, 0.88, 0.62]} rotation-z={-0.2 * k} c={c} />
        {/* Front legs reach forward, back legs push back */}
        <Cyl s={[0.1, 0.56, 0.1]} at={[0.12 * k, -0.25, 0.38]} rotation-x={-0.9} c={c} />
        <Ball s={[0.12, 0.1, 0.12]} at={[0.12 * k, -0.42, 0.6]} c={hoof} />
        <Cyl s={[0.1, 0.56, 0.1]} at={[0.12 * k, -0.32, -0.38]} rotation-x={0.5} c={c} />
        <Ball s={[0.12, 0.1, 0.12]} at={[0.12 * k, -0.56, -0.51]} c={hoof} />
      </group>)}
      {[0, 1, 2, 3, 4].map((m) => <Box key={m} s={[0.07, 0.16, 0.14]} at={[0, 0.84 - m * 0.13, 0.62 - m * 0.09]} rotation-x={0.55} c={mane} />)}
      <Cyl s={[0.12, 0.48, 0.12]} at={[0, 0.03, -0.62]} rotation-x={0.6} c={mane} />
      {/* Saddle, blanket and stirrups */}
      <Box s={[0.46, 0.06, 0.4]} at={[0, 0.235, -0.04]} c="#c83313" />
      <Box s={[0.5, 0.025, 0.46]} at={[0, 0.2, -0.04]} c="#ffd166" />
      {[1, -1].map((k) => <Box key={`s${k}`} s={[0.03, 0.34, 0.03]} at={[0.24 * k, 0.05, -0.04]} c="#ffd166" />)}
      <Box s={[0.44, 0.06, 0.1]} at={[0, 0.5, 0.5]} rotation-x={0.55} c="#c83313" />
    </>
  )
}

/**
 * Soft halos round the brightest lights. They ignore the night haze, so the carnival glows on its rise
 * when you look over from the stage.
 */
function Glows() {
  const { fixed, rim } = useMemo(() => {
    const fixed: number[] = []
    const col: number[] = []
    const add = (x: number, y: number, z: number, c: string) => { fixed.push(x, y, z); col.push(...new THREE.Color(c).toArray()) }
    for (let i = 0; i < TRACK.pts.length; i += 14) { const p = TRACK.pts[i]; add(p[0], p[1] + 0.3, p[2], BULBS[(i / 14) % BULBS.length | 0]) }
    for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; add(CAROUSEL.x + Math.cos(a) * (CAROUSEL.r + 0.55), 5.6, CAROUSEL.z + Math.sin(a) * (CAROUSEL.r + 0.55), BULBS[k % BULBS.length]) }
    for (const b of GAME_BOOTHS) for (let k = 0; k < 8; k++) add(b.x - BOOTH_HALF.x + k * 1.03, 4.1, b.z + BOOTH_HALF.z + 0.4, BULBS[k % BULBS.length])
    for (let k = 0; k < 12; k++) add(-104.6, 9.6, 23 + k * 1.4, k % 2 ? '#ff5d8f' : '#ffd166')
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(fixed, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    const rimPos: number[] = []
    const rimCol: number[] = []
    for (const x of [-1, 1]) for (let i = 0; i < 48; i += 2) { const a = (i / 48) * Math.PI * 2; rimPos.push(x, Math.sin(a) * (FERRIS.r + 0.2), Math.cos(a) * (FERRIS.r + 0.2)); rimCol.push(...new THREE.Color(BULBS[i % BULBS.length]).toArray()) }
    const r = new THREE.BufferGeometry()
    r.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3))
    r.setAttribute('color', new THREE.Float32BufferAttribute(rimCol, 3))
    return { fixed: g, rim: r }
  }, [])
  const mat = useMemo(() => new THREE.PointsMaterial({ size: 2.2, map: glowDot, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true }), [])
  const wheel = useRef<THREE.Group>(null!)
  useFestFrame(() => { wheel.current.rotation.x = -((serverNow() % FERRIS.periodMs) / FERRIS.periodMs) * Math.PI * 2 }, true)
  return (
    <>
      <points geometry={fixed} material={mat} />
      <group ref={wheel} position={[FERRIS.x, FERRIS.y, FERRIS.z]}><points geometry={rim} material={mat} /></group>
    </>
  )
}

/**
 * A warm glow over the carnival, the way a fair lights up the night when you see it from across the
 * park. It is not fogged and fades out as you walk in, so up close only the lights themselves remain.
 * Two layers: a bright one low over the rides and a wide, faint one that lights the sky above them.
 */
const HAZE = [
  { y: 9, w: 96, h: 34, a: 0.42, lo: '#ff9a5c', hi: '#ff6fae' },
  { y: 22, w: 190, h: 80, a: 0.2, lo: '#ff8f6b', hi: '#7f6bff' },
] as const
function Haze() {
  const cx = (CARNIVAL.x0 + CARNIVAL.x1) / 2
  const cz = (CARNIVAL.z0 + CARNIVAL.z1) / 2
  const mats = useMemo(() => HAZE.map((l) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { lo: { value: new THREE.Color(l.lo) }, hi: { value: new THREE.Color(l.hi) }, a: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 lo, hi; uniform float a, t; varying vec2 v; void main(){
      float r = length(vec2(v.x, v.y * (v.y < 0. ? 2.2 : 1.)));
      float k = exp(-r * r * 3.2) * (1. - smoothstep(.85, 1., r)) * (.92 + .08 * sin(t * 1.3 + v.x * 3.));
      gl_FragColor = vec4(mix(lo, hi, clamp(v.y * .5 + .5, 0., 1.)), k * a); }`,
  })), [])
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFestFrame(({ camera, clock }) => {
    const d = Math.hypot(camera.position.x - cx, camera.position.z - cz)
    // Nothing inside the carnival, full from the park gate on
    const fade = THREE.MathUtils.smoothstep(d, 40, 85)
    const ry = Math.atan2(camera.position.x - cx, camera.position.z - cz)
    refs.current.forEach((m, i) => {
      if (!m) return
      m.visible = fade > 0.01
      m.rotation.y = ry
      const u = mats[i].uniforms
      u.a.value = HAZE[i].a * fade * (0.06 + 0.94 * sky.dark)
      u.t.value = clock.elapsedTime
    })
  }, true)
  return (
    <>
      {HAZE.map((l, i) => (
        <mesh key={i} ref={(m) => { refs.current[i] = m }} position={[cx, l.y, cz]} material={mats[i]} renderOrder={2}>
          <planeGeometry args={[l.w, l.h]} />
        </mesh>
      ))}
    </>
  )
}

/** Three searchlights that sweep the sky over the carnival, seen from everywhere. */
function Beams() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const spots = [[-152, -6, '#ff8fd0'], [-108, 2, '#8fd6ff'], [-152, 79, '#ffd166']] as const
  const mat = useMemo(() => spots.map(([, , c]) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { c: { value: new THREE.Color(c) }, k: { value: 1 } },
    vertexShader: 'varying float v; void main(){ v = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 c; uniform float k; varying float v; void main(){ gl_FragColor = vec4(c, pow(1. - v, 1.6) * .22 * k); }',
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [])
  const cones = useRef<(THREE.Mesh | null)[]>([])
  useEffect(() => {
    const mine = cones.current.flatMap((cone, i): Shaft[] => (cone ? [{ cone, tip: new THREE.Vector3(0, -30, 0), way: new THREE.Vector3(0, 1, 0), color: mat[i].uniforms.c.value, k: 0.3, r: 0.4, wide: 0.05, far: 110 }] : []))
    mine.forEach((l) => shafts.add(l))
    return () => mine.forEach((l) => shafts.delete(l))
  }, [mat])
  useFestFrame(() => {
    const t = serverNow() / 1000
    // The sun outshines them
    const k = 0.15 + 0.85 * sky.dark
    mat.forEach((m) => { m.uniforms.k.value = k })
    cones.current.forEach((c) => shafts.forEach((l) => { if (l.cone === c) l.k = 0.3 * k }))
    refs.current.forEach((g, i) => { if (g) { g.rotation.z = Math.sin(t * 0.21 + i * 2.1) * 0.55; g.rotation.x = Math.cos(t * 0.17 + i) * 0.35 } })
  }, true)
  return (
    <>
      {spots.map(([x, z], i) => (
        <group key={i} position={[x, 0.6, z]}>
          <Cyl s={[0.9, 1.2, 0.9]} at={[0, 0, 0]} c="#2b2f36" />
          <group ref={(g) => { refs.current[i] = g }}>
            <mesh ref={(m) => { cones.current[i] = m }} position-y={30} material={mat[i]}><cylinderGeometry args={[3.2, 0.35, 60, 20, 1, true]} /></mesh>
          </group>
        </group>
      ))}
    </>
  )
}

/** A big neon word on a frame at the carnival's edge, facing the festival. */
function NeonSign() {
  // Letters drawn with light bars: C A R N I V A L
  const bars: [number, number, number, number][] = []
  const L = (x: number, segs: [number, number, number, number][]) => segs.forEach(([a, b, c, d]) => bars.push([x + a, b, x + c, d]))
  const letters: [number, number, number, number][][] = [
    [[1, 0, 0, 0], [0, 0, 0, 2], [0, 2, 1, 2]],
    [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.25, 1, 0.75, 1]],
    [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 0, 1], [0, 1, 1, 0]],
    [[0, 0, 0, 2], [0, 2, 1, 0], [1, 0, 1, 2]],
    [[0.5, 0, 0.5, 2]],
    [[0, 2, 0.5, 0], [0.5, 0, 1, 2]],
    [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.25, 1, 0.75, 1]],
    [[0, 2, 0, 0], [0, 0, 1, 0]],
  ]
  letters.forEach((segs, i) => L(i * 1.5, segs))
  return (
    <group position={[-104.6, 8, 31]} rotation-y={Math.PI / 2}>
      {[-6.6, 6.6].map((x) => <Cyl key={x} s={[0.22, 8.4, 0.22]} at={[x, -3.8, -0.1]} c="#2b2f36" />)}
      <Box s={[13.6, 3, 0.15]} at={[0, 1, -0.15]} c="#1b1c20" />
      <group position={[-5.6, 0, 0]}>
        {bars.map(([x0, y0, x1, y1], k) => {
          const len = Math.hypot(x1 - x0, y1 - y0) || 0.1
          return <Box key={k} s={[0.13, len + 0.1, 0.1]} at={[(x0 + x1) / 2, (y0 + y1) / 2, 0]} rotation-z={-Math.atan2(x1 - x0, y1 - y0)} c={k % 3 ? '#ff5d8f' : '#ffd166'} glow={1} />
        })}
      </group>
    </group>
  )
}

/**
 * Light poles along the north walk and down the middle walk, with a wire between each pair
 * that carries bulbs, and pennant flags a little lower. Everything hangs from a wire on a pole, and the
 * lines keep clear of the rides and buildings.
 */
const POLES = {
  north: [-150, -140, -130, -118, -108].map((x) => [x, 4.5] as const),
  // None along the south walk: it runs right beside the roller coaster's station and track
  middle: [4.5, 27].map((z) => [-127.5, z] as const),
}
const SPANS = (() => {
  const out: { a: [number, number]; b: [number, number]; lanterns: boolean }[] = []
  for (const [k, row] of Object.entries(POLES)) for (let i = 1; i < row.length; i++) out.push({ a: [row[i - 1][0], row[i - 1][1]], b: [row[i][0], row[i][1]], lanterns: k === 'middle' })
  return out
})()
const sagAt = (a: [number, number], b: [number, number], t: number, top: number, sag: number): V3 => [a[0] + (b[0] - a[0]) * t, top - Math.sin(t * Math.PI) * sag, a[1] + (b[1] - a[1]) * t]
function Lights() {
  const out: React.ReactNode[] = []
  const flags = ['#ff5d8f', '#ffd166', '#5fd3ff', '#7fe0b8', '#ffffff']
  const poles = [...POLES.north, ...POLES.middle]
  poles.forEach(([x, z], i) => {
    out.push(<Cyl key={`p${i}`} s={[0.14, 5.6, 0.14]} at={[x, 2.8, z]} c="#2b2f36" />)
    out.push(<Ball key={`pt${i}`} s={[0.26, 0.26, 0.26]} at={[x, 5.65, z]} c="#ffe2a6" glow={1} />)
  })
  SPANS.forEach(({ a, b, lanterns }, j) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.round(len / 0.6)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      out.push(<Ball key={`b${j}.${i}`} s={[0.18, 0.18, 0.18]} at={sagAt(a, b, t, 5.4, 0.8)} c={BULBS[i % BULBS.length]} glow={1} />)
    }
    // Flags on a lower wire, pointing down from it
    const m = Math.round(len / 0.75)
    const ry = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2
    for (let i = 0; i < m; i++) {
      const t = (i + 0.5) / m
      const [x, y, z] = sagAt(a, b, t, 4.7, 0.9)
      out.push(<Cone key={`f${j}.${i}`} s={[0.42, 0.5, 0.05]} at={[x, y - 0.25, z]} rotation-y={ry} rotation-z={Math.PI} c={flags[i % flags.length]} />)
    }
    if (lanterns) for (let i = 1; i < 4; i++) {
      const [x, y, z] = sagAt(a, b, i / 4, 5.4, 0.8)
      out.push(<Cyl key={`lc${j}.${i}`} s={[0.02, 0.4, 0.02]} at={[x, y - 0.2, z]} c="#2b2f36" />)
      out.push(<Ball key={`l${j}.${i}`} s={[0.42, 0.5, 0.42]} at={[x, y - 0.6, z]} c={['#ff5d6b', '#ffb84d', '#ff8fd0'][(i + j) % 3]} glow={0.9} />)
    }
  })
  return <>{out}</>
}
/** The wires themselves, as thin bars along each sagging span. */
function Wires() {
  const items = useMemo(() => {
    const bars: [V3, V3, number][] = []
    for (const { a, b } of SPANS) for (const [top, sag] of [[5.4, 0.8], [4.7, 0.9]]) {
      const n = 12
      for (let i = 0; i < n; i++) bars.push([sagAt(a, b, i / n, top, sag), sagAt(a, b, (i + 1) / n, top, sag), 0.025])
    }
    return bars
  }, [])
  return <Bars items={items} c="#2b2f36" />
}

/**
 * The wheel itself turns, and each cabin hangs straight down from its pin between the two rims. The
 * cabins are open above a low wall, with a bench along the east side, so riders face west with the
 * festival behind them: a selfie from the cabin has the main stage as its backdrop. While you take
 * one up there the wheel's own frame steps out of the picture.
 */
function Ferris() {
  const wheel = useRef<THREE.Group>(null!)
  const legs = useRef<THREE.Group>(null!)
  const cabins = useRef<(THREE.Group | null)[]>([])
  useFestFrame(() => {
    const now = serverNow()
    wheel.current.rotation.x = -((now % FERRIS.periodMs) / FERRIS.periodMs) * Math.PI * 2
    const clear = cam.photo && cam.selfie && seat.on?.kind === 'ferris'
    wheel.current.visible = legs.current.visible = !clear
    for (let i = 0; i < FERRIS.cabins; i++) {
      const g = cabins.current[i]
      if (!g) continue
      const [x, y, z] = ferrisCabin(i, now)
      g.position.set(x, y, z)
      g.rotation.z = Math.sin(now / 900 + i) * 0.025
    }
  }, true)
  const spokes = Array.from({ length: FERRIS.cabins }, (_, i) => (i / FERRIS.cabins) * Math.PI * 2)
  const W = FERRIS.w
  const COL = ['#c83313', '#2c6fa8', '#f2bf2f', '#2f8f5f']
  return (
    <group>
      <group ref={legs} position={[FERRIS.x, 0, FERRIS.z]}>
        <Bake k="ferrisLegs">
          {[-1, 1].map((s) => [-1, 1].map((k) => {
            const len = Math.hypot(6.5, FERRIS.y)
            return <Cyl key={`${s}${k}`} s={[0.5, len, 0.5]} at={[s * (W + 0.9), FERRIS.y / 2, k * 3.25]} rotation-x={-k * Math.atan2(6.5, FERRIS.y)} c="#e8eef5" />
          }))}
          {/* Cross braces between each pair of legs */}
          {[-1, 1].map((s) => [0.3, 0.6].map((h) => <Cyl key={`${s}${h}`} s={[0.2, 6.5 * 2 * (1 - h), 0.2]} at={[s * (W + 0.9), FERRIS.y * h, 0]} rotation-x={Math.PI / 2} c="#c9d2dc" />))}
          {[-1, 1].map((s) => [-1, 1].map((k) => <Box key={`${s}${k}`} s={[1.3, 0.35, 1.3]} at={[s * (W + 0.9), 0.17, k * 6.5]} c="#5a6472" />))}
          <Cyl s={[0.55, (W + 1.2) * 2, 0.55]} at={[0, FERRIS.y, 0]} rotation-z={Math.PI / 2} c="#9aa6b2" />
          {[-1, 1].map((s) => <Cyl key={s} s={[1.1, 0.5, 1.1]} at={[s * (W + 0.9), FERRIS.y, 0]} rotation-z={Math.PI / 2} c="#8a3b6b" />)}
        </Bake>
      </group>
      <group ref={wheel} position={[FERRIS.x, FERRIS.y, FERRIS.z]}>
        <Bake k="ferrisWheel">
          {[-W, W].map((x) => <group key={x}>
            {spokes.map((a, i) => <Cyl key={i} s={[0.12, FERRIS.r, 0.12]} at={[x, Math.sin(a) * FERRIS.r * 0.5, Math.cos(a) * FERRIS.r * 0.5]} rotation-x={-a + Math.PI / 2} c="#e8eef5" />)}
            {spokes.map((a, i) => {
              const b = a + Math.PI / FERRIS.cabins
              const chord = 2 * FERRIS.r * Math.sin(Math.PI / FERRIS.cabins)
              const inner = 2 * FERRIS.r * 0.62 * Math.sin(Math.PI / FERRIS.cabins)
              return <group key={`r${i}`}>
                <Cyl s={[0.24, chord, 0.24]} at={[x, Math.sin(b) * FERRIS.r * 0.99, Math.cos(b) * FERRIS.r * 0.99]} rotation-x={-b} c="#8a3b6b" />
                <Cyl s={[0.12, inner, 0.12]} at={[x, Math.sin(b) * FERRIS.r * 0.6, Math.cos(b) * FERRIS.r * 0.6]} rotation-x={-b} c="#c8417a" />
              </group>
            })}
            {Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return <Ball key={`b${i}`} s={[0.24, 0.24, 0.24]} at={[x * 1.06, Math.sin(a) * (FERRIS.r + 0.2), Math.cos(a) * (FERRIS.r + 0.2)]} c={BULBS[i % BULBS.length]} glow={1} /> })}
            <Cyl s={[1.4, 0.3, 1.4]} at={[x, 0, 0]} rotation-z={Math.PI / 2} c="#f2bf2f" glow={0.3} />
          </group>)}
          {/* The pins the cabins hang from, across the two rims */}
          {spokes.map((a, i) => <Cyl key={`x${i}`} s={[0.12, W * 2 + 0.2, 0.12]} at={[0, Math.sin(a) * FERRIS.r, Math.cos(a) * FERRIS.r]} rotation-z={Math.PI / 2} c="#9aa6b2" />)}
        </Bake>
      </group>
      <Jointed k="cabins" middle={[FERRIS.x, FERRIS.y, FERRIS.z]} reach={FERRIS.r + 5}>
        {spokes.map((_, i) => <group key={i} ref={(g) => { cabins.current[i] = g }}><Cabin c={COL[i % 4]} /></group>)}
      </Jointed>
    </group>
  )
}

/** A cabin from its pin down: hanger, roof, four posts, a waist-high wall and two benches. Riders sit on the east bench. */
function Cabin({ c }: { c: string }) {
  const hx = FERRIS.w - 0.45
  const hz = 1.4
  const floor = -FERRIS.seat - 0.45
  const wall = floor + 0.78
  return (
    <>
      <Cyl s={[0.1, 0.5, 0.1]} at={[0, -0.25, 0]} c="#9aa6b2" />
      {[-1, 1].map((k) => <Cyl key={k} s={[0.07, 0.9, 0.07]} at={[0, -0.6, k * 0.35]} rotation-x={k * 0.6} c="#9aa6b2" />)}
      <Cone s={[hx * 2 + 0.4, 0.65, hz * 2 + 0.4]} at={[0, -0.75, 0]} c={c} />
      <Box s={[hx * 2 + 0.2, 0.12, hz * 2 + 0.2]} at={[0, -1.12, 0]} c="#f6f4ee" />
      {[[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]].map(([x, z]) => <Cyl key={`${x}${z}`} s={[0.08, -1.12 - floor, 0.08]} at={[x, (floor - 1.12) / 2, z]} c="#e8eef5" />)}
      <Box s={[hx * 2 + 0.1, 0.14, hz * 2 + 0.1]} at={[0, floor, 0]} c="#2b2f36" />
      {/* Low walls all round, so the view over them stays open */}
      {[-1, 1].map((k) => <Box key={`z${k}`} s={[hx * 2, wall - floor, 0.06]} at={[0, (wall + floor) / 2, k * hz]} c={c} />)}
      {[-1, 1].map((k) => <Box key={`x${k}`} s={[0.06, wall - floor, hz * 2]} at={[k * hx, (wall + floor) / 2, 0]} c={c} />)}
      {[-1, 1].map((k) => <Box key={`rz${k}`} s={[hx * 2 + 0.1, 0.07, 0.12]} at={[0, wall, k * hz]} c="#f6f4ee" />)}
      {[-1, 1].map((k) => <Box key={`rx${k}`} s={[0.12, 0.07, hz * 2 + 0.1]} at={[k * hx, wall, 0]} c="#f6f4ee" />)}
      {/* Benches: riders on the east one, facing west */}
      {[-1, 1].map((k) => <group key={`b${k}`}>
        <Box s={[0.5, 0.1, hz * 2 - 0.2]} at={[k * (hx - 0.3), -FERRIS.seat - 0.05, 0]} c="#8a5a3a" />
        <Box s={[0.5, -FERRIS.seat - 0.1 - floor, 0.1]} at={[k * (hx - 0.3), (floor - FERRIS.seat) / 2, 0]} c="#5a3a26" />
      </group>)}
      <Ball s={[0.2, 0.2, 0.2]} at={[0, -1.25, 0]} c="#ffe2a6" glow={1} />
      {Array.from({ length: 8 }, (_, k) => <Ball key={`l${k}`} s={[0.1, 0.1, 0.1]} at={[-hx + (k % 4) * ((hx * 2) / 3), -1.2, k < 4 ? hz + 0.08 : -hz - 0.08]} c={BULBS[k % BULBS.length]} glow={1} />)}
    </>
  )
}

/** Swing seats hang on their ropes, and swing with whoever sits on them. */
function Swings() {
  const arms = useRef<(THREE.Group | null)[]>([])
  useFestFrame(() => {
    const who = [me, ...ents.values()]
    SWINGS.seats.forEach((z, i) => {
      const g = arms.current[i]
      if (!g) return
      const on = who.find((e) => e.anim === Anim.swing && Math.abs(e.pos.z - z) < 0.4 && Math.abs(e.pos.x - SWINGS.x) < SWINGS.len + 0.2)
      const want = on ? -Math.asin(Math.max(-1, Math.min(1, (SWINGS.x - on.pos.x) / SWINGS.len))) : 0
      g.rotation.z += (want - g.rotation.z) * (on ? 0.6 : 0.08)
    })
  }, true)
  return (
    <Jointed k="swings" middle={[SWINGS.x, SWINGS.y / 2, (SWINGS.seats[0] + SWINGS.seats[SWINGS.seats.length - 1]) / 2]} reach={SWINGS.len + 3}>
      {SWINGS.seats.map((z, i) => (
        <group key={z} ref={(g) => { arms.current[i] = g }} position={[SWINGS.x, SWINGS.y, z]}>
          {[-0.24, 0.24].map((dz) => <Cyl key={dz} s={[0.025, SWINGS.len, 0.025]} at={[0, -SWINGS.len / 2, dz]} c="#9aa6b2" />)}
          <Box s={[0.42, 0.05, 0.56]} at={[0, -SWINGS.len, 0]} c="#2c6fa8" />
        </group>
      ))}
    </Jointed>
  )
}

const CAR_COLORS = ['#c8417a', '#3d4fb0', '#f2a33a']
/**
 * One car of the train: a glossy shell with a gold stripe, two padded bucket seats side by side with
 * headrests and lap bars, wheel bogies on both rails, and on the front car a pointed nose with
 * headlights. Tail lights glow on the back of every car.
 */
function CoasterCar({ front, c }: { front: boolean; c: string }) {
  const seat = COASTER.seat
  return (
    <>
      {/* Chassis and bogies, one on each rail */}
      <Box s={[1.1, 0.14, 2.1]} at={[0, 0.02, 0]} c="#2b2f36" />
      {[-0.5, 0.5].flatMap((x) => [-0.75, 0.75].map((z) => <Cyl key={`${x}${z}`} s={[0.22, 0.12, 0.22]} at={[x, -0.06, z]} rotation-z={Math.PI / 2} c="#1b1c20" />))}
      {[-0.5, 0.5].map((x) => <Box key={x} s={[0.12, 0.1, 1.8]} at={[x, -0.02, 0]} c="#55606e" />)}
      {/* The shell: low sides, rounded front and back, and a stripe along it */}
      {[-0.62, 0.62].map((x) => <Box key={x} s={[0.1, 0.5, 2.1]} at={[x, 0.33, 0]} c={c} />)}
      <Cyl s={[1.34, 0.5, 0.5]} at={[0, 0.33, 1.02]} rotation-z={Math.PI / 2} c={c} />
      <Box s={[1.34, 0.62, 0.14]} at={[0, 0.39, -1.06]} c={c} />
      {[-0.68, 0.68].map((x) => <Box key={`s${x}`} s={[0.02, 0.07, 2.05]} at={[x, 0.42, 0]} c="#ffd166" glow={0.7} />)}
      {[-0.62, 0.62].map((x) => <Box key={`r${x}`} s={[0.14, 0.05, 2.1]} at={[x, 0.6, 0]} c="#ffd166" />)}
      {/* Two bucket seats with headrests and padded lap bars */}
      {[-seat, seat].map((x) => (
        <group key={x}>
          <Box s={[0.5, 0.12, 0.62]} at={[x, 0.24, 0.05]} c="#3a1f3a" />
          <Box s={[0.52, 0.72, 0.14]} at={[x, 0.58, -0.32]} rotation-x={-0.12} c="#3a1f3a" />
          <Ball s={[0.34, 0.24, 0.16]} at={[x, 1.02, -0.38]} c="#3a1f3a" />
          <Cyl s={[0.06, 0.48, 0.06]} at={[x, 0.78, 0.34]} rotation-z={Math.PI / 2} c="#ffd166" />
          <Cyl s={[0.05, 0.28, 0.05]} at={[x, 0.68, 0.42]} c="#d5dae2" />
        </group>
      ))}
      {/* Tail lights, and on the front car the nose and headlights */}
      {[-0.42, 0.42].map((x) => <Ball key={`t${x}`} s={[0.12, 0.12, 0.06]} at={[x, 0.45, -1.14]} c="#ff3b4a" glow={1} />)}
      {front && <Cone s={[1.16, 0.7, 0.62]} at={[0, 0.36, 1.48]} rotation-x={Math.PI / 2} c={c} />}
      {front && <Box s={[1.1, 0.05, 0.4]} at={[0, 0.62, 1.2]} c="#ffd166" />}
      {front && [-0.38, 0.38].map((x) => <Ball key={`h${x}`} s={[0.16, 0.16, 0.08]} at={[x, 0.45, 1.36]} c="#fff6bd" glow={1} />)}
    </>
  )
}
/** Rails, supports and the train, which goes round on server time. */
/** A ball round the whole track. */
const ROOM = (() => {
  const { center, radius } = new THREE.Box3().setFromPoints(TRACK.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))).getBoundingSphere(new THREE.Sphere())
  return { middle: center.toArray(), reach: radius + 3 }
})()
function Coaster() {
  const lite = useLite()
  const { rails, supports } = useMemo(() => {
    const n = TRACK.pts.length
    const side = (k: number) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i < n; i += 4) {
        const a = TRACK.pts[i]
        const b = TRACK.pts[(i + 1) % n]
        const ry = Math.atan2(b[0] - a[0], b[2] - a[2])
        // Banked like the cars: the outer rail rises in a fast curve
        const bank = TRACK.bank[i]
        pts.push(new THREE.Vector3(a[0] + Math.cos(ry) * k * Math.cos(bank), a[1] - k * Math.sin(bank), a[2] - Math.sin(ry) * k * Math.cos(bank)))
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), pts.length * (lite ? 1 : 2), 0.09, lite ? 4 : 6, true)
    }
    const supports: { x: number; y: number; z: number }[] = []
    for (let i = 0; i < n; i += 18) {
      const p = TRACK.pts[i]
      if (p[1] > 1.4) supports.push({ x: p[0], y: p[1], z: p[2] })
    }
    return { rails: [side(0.5), side(-0.5), side(0).translate(0, -0.18, 0)], supports }
  }, [lite])
  const cars = useRef<(THREE.Group | null)[]>([])
  useFestFrame(() => {
    const t = trainAt(serverNow())
    for (let n = 0; n < COASTER.cars; n++) {
      const g = cars.current[n]
      if (!g) continue
      const { p, ry, pitch, roll } = trackAt(t.d - n * COASTER.carGap)
      g.position.set(p[0], p[1], p[2])
      g.rotation.set(0, ry, 0)
      // Nose up on a climb; the inside of a curve dips
      g.children[0].rotation.set(-pitch, 0, -roll)
    }
  }, true)
  return (
    <group>
      {rails.map((g, i) => <mesh key={i} geometry={g}><meshLambertMaterial color={i === 2 ? '#8a3b6b' : '#e8eef5'} /></mesh>)}
      <Bake k="coasterLegs">
        {supports.map((s, i) => <Cyl key={i} s={[0.22, s.y, 0.22]} at={[s.x, s.y / 2, s.z]} c="#c83313" />)}
      </Bake>
      <Jointed k="train" {...ROOM}>
        {Array.from({ length: COASTER.cars }, (_, n) => (
          <group key={n} ref={(g) => { cars.current[n] = g }}>
            <group>
              <CoasterCar front={n === 0} c={CAR_COLORS[n % CAR_COLORS.length]} />
            </group>
          </group>
        ))}
      </Jointed>
    </group>
  )
}
