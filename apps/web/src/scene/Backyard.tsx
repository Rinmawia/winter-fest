import { BACKYARD, COSMOS, RESTROOMS, ZIP, hill } from '@winter-fest/shared'
import { useMemo } from 'react'
import { blip } from '../lib/audio.ts'
import { rideZip, seat } from '../lib/fun.ts'
import { toast } from '../lib/store.ts'
import type { Offer, V3 } from './Park.tsx'
import { Bake, Bars, type Bar, Box, Cyl, Many, type Placed, Sign } from './prims.tsx'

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
      </Bake>
      <Cables />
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
  for (let x = BACKYARD.x0; x < BACKYARD.x1; x += 6) rail(Math.min(x + 3, (x + BACKYARD.x1) / 2), BACKYARD.z0 - 0.3, Math.min(6, BACKYARD.x1 - x), 0.08, `n${x}`)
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
    // The lift cage at the park tower, and the boarding steps by the two pads
    boxes.push(<Box key="cage" s={[1.6, 0.15, 1.6]} at={[ZIP.x, hill(ZIP.x) + 0.08, ZIP.z]} c="#c98bff" />)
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

/** Cosmos flowers in rows on brown beds: pink, magenta and white heads on thin stems over a soft green. */
function Cosmos() {
  const { stems, heads, hearts, leaves } = useMemo(() => {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const stems: Placed[] = []
    const heads: Placed[] = []
    const hearts: Placed[] = []
    const leaves: Placed[] = []
    const tones = ['#ff8fc4', '#f05a9e', '#ffffff', '#ffc2de', '#d6388a', '#ffb3d1']
    for (const f of COSMOS) {
      for (let x = f.x0 + 0.3; x < f.x1 - 0.2; x += 0.42) {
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
    return { stems, heads, hearts, leaves }
  }, [])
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
      <Many kind="ball" items={leaves} c="#3f7d4a" />
      <Many kind="cyl" items={stems} c="#4f8a3e" />
      <Many kind="cyl" items={heads} c="#ff8fc4" glow={0.25} />
      <Many kind="ball" items={hearts} c="#f6c33a" glow={0.3} />
    </>
  )
}

