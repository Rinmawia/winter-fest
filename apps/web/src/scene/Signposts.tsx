import { PLACES, type PlaceId, SIGNPOSTS, hill } from '@winter-fest/shared'
import { useMemo } from 'react'
import * as THREE from 'three'
import { Bake, Box, Cyl, Ball, GEO, fitText, makeCanvas } from './prims.tsx'

const BOARD = { w: 1.9, h: 0.34, gap: 0.42, top: 2.75 }
/** Each place has its own colour, the same on every post, so a colour can be followed across the fest. */
const COLORS: Record<PlaceId, string> = {
  stage: '#c8417a', entrance: '#2c6fa8', park: '#2f6a4a', zip: '#6a3fb0', gym: '#3f7d5a', carnival: '#c83313',
  ferris: '#d0661c', coaster: '#b8332b', carousel: '#a8487a', kids: '#2f8a9a', shops: '#7a4a2b', arcade: '#3d4fb0',
  photo: '#b0458f', yard: '#55606e', restrooms: '#1d3f8a', landing: '#6a3fb0', cosmos: '#c05a8a', ramhlun: '#8f1d26', tlang: '#4d7a2c', river: '#2a7f8a', camp: '#4d7a2c', peak: '#4d7a2c',
}
const boards = new Map<string, THREE.Texture>()
/** A board's face: the arrow at the end that points the way, the place and how far it is. */
function face(to: PlaceId, metres: number, right: boolean) {
  const key = `${to}|${metres}|${right}`
  const old = boards.get(key)
  if (old) return old
  const w = 512
  const h = Math.round((w * BOARD.h) / BOARD.w)
  const { g, tex } = makeCanvas(w, h)
  g.fillStyle = COLORS[to]
  // The pointed end, as on a fingerpost
  const tip = h * 0.5
  g.beginPath()
  if (right) { g.moveTo(0, 0); g.lineTo(w - tip, 0); g.lineTo(w, h / 2); g.lineTo(w - tip, h); g.lineTo(0, h) }
  else { g.moveTo(w, 0); g.lineTo(tip, 0); g.lineTo(0, h / 2); g.lineTo(tip, h); g.lineTo(w, h) }
  g.closePath()
  g.fill()
  g.fillStyle = '#ffffff'
  const textX = right ? w * 0.44 : w * 0.56
  const p = PLACES[to]
  fitText(g, 'sign' in p ? p.sign : p.name, textX, h * 0.52, w * 0.62, h * 0.7, h * 0.56)
  g.fillStyle = '#ffffffcc'
  fitText(g, `${metres} m`, right ? w * 0.86 : w * 0.14, h * 0.52, w * 0.16, h * 0.5, h * 0.4, 700)
  tex.anisotropy = 4
  boards.set(key, tex)
  return tex
}

/** One board, pointing from the post towards its place, readable from both sides. */
function Board({ x, z, to, i }: { x: number; z: number; to: PlaceId; i: number }) {
  const p = PLACES[to]
  const dx = p.x - x
  const dz = p.z - z
  // Local +x points the way; distances rounded to five metres read like a real sign
  const ry = Math.atan2(-dz, dx)
  const metres = Math.max(5, Math.round(Math.hypot(dx, dz) / 5) * 5)
  const front = useMemo(() => face(to, metres, true), [to, metres])
  const back = useMemo(() => face(to, metres, false), [to, metres])
  return (
    <group position={[0, BOARD.top - i * BOARD.gap, 0]} rotation-y={ry}>
      <mesh geometry={GEO.plane} position={[BOARD.w / 2 + 0.08, 0, 0.026]} scale={[BOARD.w, BOARD.h, 1]}><meshBasicMaterial map={front} transparent alphaTest={0.5} /></mesh>
      <mesh geometry={GEO.plane} position={[BOARD.w / 2 + 0.08, 0, -0.026]} rotation-y={Math.PI} scale={[BOARD.w, BOARD.h, 1]}><meshBasicMaterial map={back} transparent alphaTest={0.5} /></mesh>
    </group>
  )
}

/** Fingerposts at the crossroads: a pole with a board for each place, pointing straight at it. */
export function Signposts() {
  return (
    <group>
      {SIGNPOSTS.map((s, k) => (
        <group key={k} position={[s.x, hill(s.x), s.z]}>
          <Bake k="signpost">
            <Cyl s={[0.14, 3.15, 0.14]} at={[0, 1.58, 0]} c="#3a2a20" />
            <Cyl s={[0.36, 0.12, 0.36]} at={[0, 0.06, 0]} c="#2b2f36" />
            <Ball s={[0.2, 0.2, 0.2]} at={[0, 3.2, 0]} c="#ffe2a6" glow={1} />
            <Box s={[0.05, 0.5, 0.05]} at={[0, 2.95, 0]} c="#3a2a20" />
          </Bake>
          {s.to.map((to, i) => <Board key={to} x={s.x} z={s.z} to={to} i={i} />)}
        </group>
      ))}
    </group>
  )
}
