import { BACKYARD, RN_LANES, COSMOS, RESTROOMS, ZIP, hill } from '@winter-fest/shared'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reach } from '../lib/farSight.ts'
import { blip } from '../lib/audio.ts'
import { rideZip, seat } from '../lib/fun.ts'
import { ents, me } from '../lib/runtime.ts'
import { toast } from '../lib/store.ts'
import type { Offer, V3 } from './Park.tsx'
import { Bake, Bars, type Bar, Box, Cone, Cyl, Many, type Placed, Sign } from './prims.tsx'
import { useFestFrame } from './Areas.tsx'

/**
 * The spots added from the plan: the zip line from the park over the stage, the restrooms in the back
 * yard's west corner, and the cosmos fields behind the stage.
 */
const PADS = ZIP.lines.map((l, i) => ({ x: ZIP.x + ZIP.half + 1.1, z: ZIP.z + (i ? 1.1 : -1.1), line: i, name: l.name }))

export function backyardOffers(offer: Offer, x: number, z: number) {
  if (seat.on) return
  if (Math.hypot(x - ZIP.x, z - ZIP.z) < 8) PADS.forEach((p) => offer(p.x, p.z, 1.6, `zip${p.line}`, `Zip line to ${p.name}`, () => rideZip(p.line), hill(p.x) + 2.6))
  if (z < BACKYARD.z1 + 2 && x < RESTROOMS.x1 + 6) {
    for (const d of RESTROOMS.doors) {
      offer(RESTROOMS.x1 + 0.9, d.z, 2, `wc${d.z}`, d.men ? "Use the men's room" : "Use the women's room", () => { blip('good'); toast('All freshened up. Back to the fest!') }, 2.6)
    }
  }
}

export function Backyard() {
  return (
    <group>
      <Bake k="backyard">
        <Restrooms />
        <Fence />
        <Towers />
        <Bunting />
      </Bake>
      {TOWERS.map((t) => <TowerBanners key={t.k} {...t} />)}
      <Cables />
      <Harnesses />
      <Elevators />
      <Cosmos />
      {COSMOS.slice(0, 2).map((f, i) => <Sign key={i} text="Cosmos garden" sub="Planted for the fest" w={3.2} h={0.9} bg="#7a4a2b" fg="#ffe9f3" at={[i ? f.x0 - 0.2 : f.x1 + 0.2, 1.3, f.z1 + 0.4]} />)}
      <Sign text="Restrooms" w={4} h={0.9} bg="#1d3f8a" fg="#ffffff" at={[RESTROOMS.x1 + 0.72, RESTROOMS.h + 0.72, (RESTROOMS.z0 + RESTROOMS.z1) / 2]} ry={Math.PI / 2} />
      {RESTROOMS.doors.map((d) => <Sign key={d.z} text={d.men ? 'Men' : 'Women'} w={1.4} h={0.45} bg={d.men ? '#2c6fa8' : '#c8417a'} fg="#ffffff" at={[RESTROOMS.x1 + 0.08, 2.45, d.z]} ry={Math.PI / 2} />)}
      {PADS.map((p) => <Sign key={p.line} text="Zip line" sub={`To ${p.name}`} w={1.9} h={0.7} bg="#6a3fb0" fg="#ffffff" at={[p.x + 0.9, hill(p.x) + 1.6, p.z + (p.line ? 0.9 : -0.9)]} ry={Math.PI / 2} />)}
      {ZIP.lines.map((l, i) => <Sign key={i} text="Zip line landing" sub="From the park" w={2.6} h={0.75} bg="#6a3fb0" fg="#ffffff" at={[l.x, 2.2, l.z + ZIP.half + 0.06]} />)}
    </group>
  )
}

/** A block with two doors facing the festival, a roof that overhangs them and a lamp over each. */
function Restrooms() {
  const { x0, x1, z0, z1, h } = RESTROOMS
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  return (
    <>
      <Box s={[x1 - x0, h, z1 - z0]} at={[cx, h / 2, cz]} c="#e8e1d4" />
      <Box s={[x1 - x0 + 1.2, 0.3, z1 - z0 + 0.8]} at={[cx + 0.4, h + 0.15, cz]} c="#3b4250" />
      <Box s={[0.12, 0.5, z1 - z0]} at={[x1 + 0.02, 0.25, cz]} c="#b9b1a2" />
      <Cyl s={[0.4, 0.6, 0.4]} at={[cx - 1.5, h + 0.6, cz]} c="#7d8592" />
      {RESTROOMS.doors.map((d) => (
        <group key={d.z}>
          <Box s={[0.1, 2.2, 1.3]} at={[x1 + 0.04, 1.1, d.z]} c={d.men ? '#24507f' : '#8f2f5c'} />
          <Box s={[0.12, 0.08, 0.1]} at={[x1 + 0.1, 1.05, d.z + 0.45]} c="#d9d4c7" />
          <Box s={[0.3, 0.12, 0.3]} at={[x1 + 0.25, 3.05, d.z]} c="#ffe2a6" glow={1} />
        </group>
      ))}
      {/* A basin between the doors */}
      <Box s={[0.6, 0.9, 1.6]} at={[x1 + 0.35, 0.45, (RESTROOMS.doors[0].z + RESTROOMS.doors[1].z) / 2]} c="#cfd6dd" />
      <Box s={[0.5, 0.12, 1.4]} at={[x1 + 0.38, 0.92, (RESTROOMS.doors[0].z + RESTROOMS.doors[1].z) / 2]} c="#9fb4c6" />
    </>
  )
}

/** A low wooden fence round the back yard, on the sides that face the wood. */
function Fence() {
  const out: React.ReactNode[] = []
  const rail = (x: number, z: number, w: number, d: number, k: string) => {
    for (const y of [0.5, 1.05]) out.push(<Box key={`${k}${y}`} s={[w, 0.12, d]} at={[x, y, z]} c="#6a4a36" />)
    out.push(<Box key={`${k}p`} s={[0.14, 1.25, 0.14]} at={[x - w / 2, 0.62, z]} c="#5a3c2a" />)
  }
  // Along the back it is open where the two lanes to Ramhlun North begin
  const ends = [BACKYARD.x0, ...RN_LANES.flatMap((l) => [l.x0, l.x1]), BACKYARD.x1]
  for (let i = 0; i < ends.length; i += 2) {
    const n = Math.ceil((ends[i + 1] - ends[i]) / 6)
    const w = (ends[i + 1] - ends[i]) / n
    for (let j = 0; j < n; j++) rail(ends[i] + (j + 0.5) * w, BACKYARD.z0 - 0.3, w, 0.08, `n${i}${j}`)
  }
  for (const s of [-1, 1]) rail(s < 0 ? BACKYARD.x0 - 0.3 : BACKYARD.x1 + 0.3, (BACKYARD.z0 + BACKYARD.z1) / 2, 0.08, BACKYARD.z1 - BACKYARD.z0, `s${s}`)
  return <>{out}</>
}

/** A lattice tower: four legs, cross braces every few metres, and a deck with a rail on top. */
function lattice(x: number, z: number, y0: number, top: number, bars: Bar[], boxes: React.ReactNode[], k: string) {
  const h = ZIP.half - 0.2
  const legs: [number, number][] = [[-h, -h], [h, -h], [h, h], [-h, h]]
  legs.forEach(([a, b]) => bars.push([[x + a, y0, z + b], [x + a, top, z + b], 0.2]))
  for (let y = y0; y < top - 1; y += 3) {
    legs.forEach(([a, b], i) => {
      const [c, d] = legs[(i + 1) % 4]
      bars.push([[x + a, y, z + b], [x + c, y + 3, z + d], 0.08], [[x + a, y + 3, z + b], [x + c, y + 3, z + d], 0.1])
    })
  }
  boxes.push(<Box key={`${k}d`} s={[ZIP.half * 2 + 0.6, 0.25, ZIP.half * 2 + 0.6]} at={[x, top, z]} c="#3a3f4a" />)
  boxes.push(<Box key={`${k}r`} s={[ZIP.half * 2 + 0.6, 0.1, ZIP.half * 2 + 0.6]} at={[x, top + 1.05, z]} c="#c98bff" glow={0.6} />)
  boxes.push(<Box key={`${k}c`} s={[ZIP.half * 2 + 1, 0.2, ZIP.half * 2 + 1]} at={[x, top + 2.6, z]} c="#6a3fb0" />)
  legs.forEach(([a, b], i) => boxes.push(<Box key={`${k}p${i}`} s={[0.12, 2.6, 0.12]} at={[x + a, top + 1.3, z + b]} c="#2b2f36" />))
  boxes.push(<Box key={`${k}l`} s={[0.4, 0.4, 0.4]} at={[x, top + 2.3, z]} c="#ffe2a6" glow={1} />)
}
function Towers() {
  const { bars, boxes } = useMemo(() => {
    const bars: Bar[] = []
    const boxes: React.ReactNode[] = []
    lattice(ZIP.x, ZIP.z, hill(ZIP.x), ZIP.y, bars, boxes, 'start')
    ZIP.lines.forEach((l, i) => lattice(l.x, l.z, 0, l.y, bars, boxes, `end${i}`))
    // The boarding steps by the two pads
    PADS.forEach((p) => boxes.push(<Box key={`pad${p.line}`} s={[1.2, 0.08, 1.2]} at={[p.x, hill(p.x) + 0.04, p.z]} c="#c98bff" glow={0.5} />))
    return { bars, boxes }
  }, [])
  return (
    <>
      <Bars items={bars} c="#4b5160" />
      {boxes}
    </>
  )
}

/** A glass cab inside each tower, from the ground to just under the deck. */
const CAB = { w: 1.5, h: 2, hang: 2.05, speed: 5 }
const glass = new THREE.MeshLambertMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
/**
 * The zip line elevators. A cab carries whoever is in its tower's shaft, you or anyone else, so it
 * matches what every player sees. Empty, the park cab waits at the bottom and the landing cabs wait
 * at the top for the next rider.
 */
function Elevators() {
  const shafts = useMemo(() => [
    { x: ZIP.x, z: ZIP.z, rest: hill(ZIP.x), y0: hill(ZIP.x), top: ZIP.y - CAB.hang },
    ...ZIP.lines.map((l) => ({ x: l.x, z: l.z, rest: l.y - CAB.hang, y0: 0, top: l.y - CAB.hang })),
  ], [])
  const refs = useRef<(THREE.Group | null)[]>([])
  useFestFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    shafts.forEach((t, i) => {
      const g = refs.current[i]
      if (!g) return
      let rider: number | null = null
      for (const e of [me, ...ents.values()]) if (Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 0.6 && e.pos.y > t.y0 - 0.1 && e.pos.y < t.top + 0.6) rider = e.pos.y
      // A rider rides it exactly; an empty cab glides back to where it waits
      if (rider !== null) g.position.y = rider
      else g.position.y += Math.sign(t.rest - g.position.y) * Math.min(Math.abs(t.rest - g.position.y), CAB.speed * dt)
    })
  })
  const h = CAB.w / 2
  const posts: [number, number][] = [[-h, -h], [h, -h], [h, h], [-h, h]]
  return (
    <>
      {shafts.map((t, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g }} position={[t.x, t.rest, t.z]}>
          <Bake k="zipcab">
            <Box s={[CAB.w, 0.1, CAB.w]} at={[0, -0.05, 0]} c="#3a3f4a" />
            <Box s={[CAB.w + 0.06, 0.12, CAB.w + 0.06]} at={[0, CAB.h, 0]} c="#6a3fb0" />
            <Box s={[CAB.w - 0.3, 0.05, CAB.w - 0.3]} at={[0, CAB.h - 0.07, 0]} c="#ffe2a6" glow={1} />
            {posts.map(([a, b], j) => <Box key={j} s={[0.07, CAB.h, 0.07]} at={[a, CAB.h / 2, b]} c="#c98bff" glow={0.4} />)}
            <Box s={[CAB.w, 0.05, 0.05]} at={[0, 1, h]} c="#c98bff" />
            <Box s={[CAB.w, 0.05, 0.05]} at={[0, 1, -h]} c="#c98bff" />
            <Box s={[0.05, 0.05, CAB.w]} at={[-h, 1, 0]} c="#c98bff" />
          </Bake>
          {/* Glass on three sides; the side facing the pads stays open as the door */}
          <mesh material={glass} position={[0, CAB.h / 2, h]}><planeGeometry args={[CAB.w, CAB.h]} /></mesh>
          <mesh material={glass} position={[0, CAB.h / 2, -h]}><planeGeometry args={[CAB.w, CAB.h]} /></mesh>
          <mesh material={glass} position={[-h, CAB.h / 2, 0]} rotation-y={Math.PI / 2}><planeGeometry args={[CAB.w, CAB.h]} /></mesh>
        </group>
      ))}
    </>
  )
}

/** Every tower: where it stands, its deck height and what its banners say. */
const TOWERS = [
  { k: 'start', x: ZIP.x, z: ZIP.z, y0: hill(ZIP.x), top: ZIP.y, sub: 'Over the stage' },
  ...ZIP.lines.map((l, i) => ({ k: `end${i}`, x: l.x, z: l.z, y0: 0, top: l.y, sub: 'Landing' })),
]
const SIDES = [0, Math.PI / 2, Math.PI, -Math.PI / 2]
/** A banner round each tower's rail, and a tall drop banner down the side that faces the festival. */
function TowerBanners({ x, z, y0, top, sub, k }: (typeof TOWERS)[number]) {
  const r = ZIP.half + 0.36
  const east = k === 'start'
  return (
    <>
      {SIDES.map((ry) => <Sign key={ry} text="ZIP LINE" sub={sub} w={3} h={0.8} bg="#6a3fb0" fg="#ffffff" at={[x + Math.sin(ry) * r, top + 0.6, z + Math.cos(ry) * r]} ry={ry} />)}
      {/* A long banner hanging down the tower, under the deck */}
      <Sign text="Winter Fest" sub="Zip line" w={1.6} h={3.2} bg="#c8417a" fg="#ffffff" at={[x + (east ? r : 0), top - 2.4, z + (east ? 0 : r)]} ry={east ? Math.PI / 2 : 0} />
      <Sign text="Hold on tight" w={1.6} h={1.1} bg="#2c6fa8" fg="#ffffff" at={[x + (east ? r : 0), Math.max(y0 + 3, top - 5.6), z + (east ? 0 : r)]} ry={east ? Math.PI / 2 : 0} />
    </>
  )
}
/** Pennant strings from each canopy corner down to the ground, and a flag on top. */
function Bunting() {
  const out: React.ReactNode[] = []
  const lines: Bar[] = []
  const colors = ['#ff5d8f', '#ffd166', '#5fd3ff', '#7fe0b8', '#c98bff']
  for (const t of TOWERS) {
    const h = ZIP.half + 0.5
    const roof = t.top + 2.7
    out.push(<Cyl key={`${t.k}pole`} s={[0.08, 2.2, 0.08]} at={[t.x, roof + 1.1, t.z]} c="#2b2f36" />)
    out.push(<Box key={`${t.k}flag`} s={[0.05, 0.8, 1.3]} at={[t.x, roof + 1.75, t.z + 0.68]} c="#ffd166" glow={0.4} />)
    ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], c) => {
      const a: V3 = [t.x + sx * h, roof, t.z + sz * h]
      const b: V3 = [t.x + sx * (h + 7), t.y0 + 0.1, t.z + sz * (h + 7)]
      // The line itself, then flags along it
      const n = 18
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n
        out.push(<Cone key={`${t.k}${c}f${i}`} s={[0.42, 0.55, 0.05]} at={[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - 0.3, a[2] + (b[2] - a[2]) * k]} rotation-y={Math.atan2(sx, sz) + Math.PI / 2} rotation-z={Math.PI} c={colors[(i + c) % colors.length]} />)
      }
      lines.push([a, b, 0.025])
    })
  }
  return <>{out}<Bars items={lines} c="#2b2f36" /></>
}

/**
 * A trolley on the cable, two straps down to a harness round the waist, for everyone riding the
 * zip line. Riders are found by where they are, so other players get theirs too.
 */
const RIGS = 8
const HANG = 2.05
function onZip(x: number, y: number, z: number): { tx: number; ty: number; tz: number; ry: number; lift: boolean } | null {
  for (const l of ZIP.lines) {
    const dx = l.x - ZIP.x
    const dz = l.z - ZIP.z
    const k = ((x - ZIP.x) * dx + (z - ZIP.z) * dz) / (dx * dx + dz * dz)
    if (k <= 0.003 || k >= 0.997) continue
    const off = Math.abs((x - ZIP.x) * dz - (z - ZIP.z) * dx) / Math.hypot(dx, dz)
    const cable = ZIP.y + (l.y - ZIP.y) * k - Math.sin(k * Math.PI) * 1.6
    if (off < 0.4 && Math.abs(y + HANG - cable) < 0.5) return { tx: ZIP.x + dx * k, ty: cable + 0.05, tz: ZIP.z + dz * k, ry: Math.atan2(dx, dz), lift: false }
  }
  // Going up or down a tower's lift
  for (const t of TOWERS) if (Math.hypot(x - t.x, z - t.z) < 0.3 && y > t.y0 + 0.4) return { tx: t.x, ty: y + HANG + 0.05, tz: t.z, ry: 0, lift: true }
  return null
}
function Harnesses() {
  const refs = useRef<(THREE.Group | null)[]>([])
  useFestFrame(() => {
    let i = 0
    for (const e of [me, ...ents.values()]) {
      if (i >= RIGS) break
      if (!e.obj?.visible && e !== me) continue
      const at = onZip(e.pos.x, e.pos.y, e.pos.z)
      if (!at) continue
      const g = refs.current[i++]
      if (!g) continue
      g.visible = true
      g.position.set(e.pos.x, e.pos.y, e.pos.z)
      g.rotation.y = e.ry
      // The trolley sits on the cable straight above; straps run from it to the harness
      const trolley = g.children[0]
      trolley.position.set(0, at.ty - e.pos.y, 0)
      trolley.rotation.y = at.ry - e.ry
      trolley.visible = !at.lift
    }
    for (; i < RIGS; i++) { const g = refs.current[i]; if (g) g.visible = false }
  })
  return (
    <>
      {Array.from({ length: RIGS }, (_, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g }} visible={false}>
          <group>
            <Box s={[0.22, 0.2, 0.42]} at={[0, 0.08, 0]} c="#c98bff" />
            {[-0.13, 0.13].map((z) => <Cyl key={z} s={[0.14, 0.05, 0.14]} at={[0, 0.02, z]} rotation-z={Math.PI / 2} c="#2b2f36" />)}
          </group>
          {/* Sat in the harness: two straps from the hands up to the trolley, a seat belt and leg loops */}
          {[-0.16, 0.16].map((x) => <Cyl key={x} s={[0.025, HANG - 1.45, 0.025]} at={[x, 1.45 + (HANG - 1.45) / 2, 0]} c="#ff8f3d" />)}
          <Cyl s={[0.44, 0.09, 0.34]} at={[0, 0.5, 0.02]} c="#ff8f3d" />
          <Box s={[0.36, 0.06, 0.42]} at={[0, 0.3, 0.12]} c="#1b1c20" />
          {[-0.12, 0.12].map((x) => <Box key={`s${x}`} s={[0.05, 0.42, 0.04]} at={[x, 0.75, 0.13]} c="#ff8f3d" />)}
        </group>
      ))}
    </>
  )
}

/** The cables, sagging a little, with a light every few metres so they show at night. */
const SEGS = 40
function Cables() {
  const { bars, bulbs } = useMemo(() => {
    const bars: Bar[] = []
    const bulbs: Placed[] = []
    const colors = ['#ff8fd0', '#ffd166', '#8fd6ff', '#c98bff']
    ZIP.lines.forEach((l) => {
      const at = (k: number): V3 => [ZIP.x + (l.x - ZIP.x) * k, ZIP.y + (l.y - ZIP.y) * k - Math.sin(k * Math.PI) * 1.6 + 0.05, ZIP.z + (l.z - ZIP.z) * k]
      for (let i = 0; i < SEGS; i++) bars.push([at(i / SEGS), at((i + 1) / SEGS), 0.06])
      const len = Math.hypot(l.x - ZIP.x, l.z - ZIP.z)
      const n = Math.round(len / 4)
      for (let i = 1; i < n; i++) bulbs.push({ at: at(i / n), s: [0.22, 0.22, 0.22], c: colors[i % colors.length] })
    })
    return { bars, bulbs }
  }, [])
  return (
    <>
      <Bars items={bars} c="#1e2229" />
      <Many kind="ball" items={bulbs} c="#ffffff" glow={1} />
    </>
  )
}

const PLOT = 9
/** Cosmos flowers in rows on brown beds: pink, magenta and white heads on thin stems over a soft green. */
function Cosmos() {
  const plots = useMemo(() => {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const plots: { x: number; z: number; stems: Placed[]; heads: Placed[]; hearts: Placed[]; leaves: Placed[] }[] = []
    const tones = ['#ff8fc4', '#f05a9e', '#ffffff', '#ffc2de', '#d6388a', '#ffb3d1']
    for (const f of COSMOS) {
      // In short lengths, so those out of sight are not drawn
      const n = Math.ceil((f.x1 - f.x0) / PLOT)
      const w = (f.x1 - f.x0) / n
      const mine = Array.from({ length: n }, (_, i) => ({ x: f.x0 + (i + 0.5) * w, z: (f.z0 + f.z1) / 2, stems: [], heads: [], hearts: [], leaves: [] }) as (typeof plots)[number])
      plots.push(...mine)
      for (let x = f.x0 + 0.3; x < f.x1 - 0.2; x += 0.42) {
        const { stems, heads, hearts, leaves } = mine[Math.min(n - 1, Math.floor((x - f.x0) / w))]
        for (let z = f.z0 + 0.3; z < f.z1 - 0.2; z += 0.42) {
          const px = x + (rnd() - 0.5) * 0.3
          const pz = z + (rnd() - 0.5) * 0.3
          const h = 0.55 + rnd() * 0.55
          stems.push({ at: [px, h / 2, pz], s: [0.03, h, 0.03] })
          const ry = rnd() * Math.PI * 2
          const tilt = 0.25 + rnd() * 0.5
          heads.push({ at: [px, h, pz], s: [0.24, 0.035, 0.24], ry, rx: tilt, c: tones[Math.floor(rnd() * tones.length)] })
          hearts.push({ at: [px, h + 0.02, pz], s: [0.07, 0.05, 0.07], c: '#f6c33a' })
          if (rnd() < 0.5) leaves.push({ at: [px, 0.22, pz], s: [0.5, 0.35, 0.5], c: rnd() < 0.5 ? '#3f7d4a' : '#4f9156' })
        }
      }
    }
    return plots
  }, [])
  const near = useRef<(THREE.Group | null)[]>([])
  const blooms = useRef<(THREE.Group | null)[]>([])
  useFestFrame(({ camera }) => {
    // From a distance only the color is left, and then only the green
    plots.forEach((p, i) => {
      const d = Math.hypot(camera.position.x - p.x, camera.position.y, camera.position.z - p.z)
      const a = near.current[i]
      const b = blooms.current[i]
      if (a) a.visible = d < reach(30)
      if (b) b.visible = d < reach(70)
    })
  })
  return (
    <>
      {COSMOS.map((f, i) => (
        <group key={i}>
          <mesh rotation-x={-Math.PI / 2} position={[(f.x0 + f.x1) / 2, 0.02, (f.z0 + f.z1) / 2]}><planeGeometry args={[f.x1 - f.x0, f.z1 - f.z0]} /><meshLambertMaterial color="#5b3f2c" /></mesh>
          {/* A low timber edge round each bed */}
          <Box s={[f.x1 - f.x0 + 0.2, 0.18, 0.12]} at={[(f.x0 + f.x1) / 2, 0.09, f.z1 + 0.06]} c="#7a5a3e" />
          <Box s={[f.x1 - f.x0 + 0.2, 0.18, 0.12]} at={[(f.x0 + f.x1) / 2, 0.09, f.z0 - 0.06]} c="#7a5a3e" />
          {[f.x0 - 0.06, f.x1 + 0.06].map((x) => <Box key={x} s={[0.12, 0.18, f.z1 - f.z0]} at={[x, 0.09, (f.z0 + f.z1) / 2]} c="#7a5a3e" />)}
        </group>
      ))}
      {plots.map((p, i) => (
        <group key={i}>
          <Many kind="ball" items={p.leaves} c="#3f7d4a" thin={2} few />
          <group ref={(g) => { blooms.current[i] = g }}><Many kind="cyl" items={p.heads} c="#ff8fc4" glow={0.25} thin={3} few /></group>
          <group ref={(g) => { near.current[i] = g }}>
            <Many kind="cyl" items={p.stems} c="#4f8a3e" thin={3} few />
            <Many kind="ball" items={p.hearts} c="#f6c33a" glow={0.3} thin={3} few />
          </group>
        </group>
      ))}
    </>
  )
}

