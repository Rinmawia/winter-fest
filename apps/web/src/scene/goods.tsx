import { type GoodsKit, STALL_HALF as H, categoryOf } from '@winter-fest/shared'
import type { ReactNode } from 'react'
import { Bake, Ball, Box, Cone, Cyl } from './prims.tsx'

/**
 * The goods at a stall or store, by its category (Rin, 2026-12-24): a little set on each side of the counter, either side
 * of the owner, and a bigger piece standing on the floor in each back corner. All made of the simple shapes and baked into
 * one mesh per stall. `c` is the business color, used for accents. Each piece's origin is where it stands, facing +z (the customers).
 */
type Look = { top: (c: string, i: number) => ReactNode; floor: (c: string, i: number) => ReactNode }
const RAINBOW = ['#e5383b', '#ff9f1c', '#ffd166', '#2ec4b6', '#3a86ff', '#8338ec', '#ff5d8f', '#06d6a0']
const hue = (i: number) => RAINBOW[((i % RAINBOW.length) + RAINBOW.length) % RAINBOW.length]
const WOOD = '#8a5a3b'
const DARK = '#2a2f38'
const WHITE = '#f4f1ea'
const GOLD = '#ffcf5a'

/** A plain table, `w` wide and `d` deep, its top at `h`. */
const Table = ({ w = 1.2, d = 0.7, h = 0.8, c = WOOD }: { w?: number; d?: number; h?: number; c?: string }) => (
  <>
    <Box s={[w, 0.06, d]} at={[0, h - 0.03, 0]} c={c} />
    {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} s={[0.06, h - 0.06, 0.06]} at={[sx * (w / 2 - 0.06), (h - 0.06) / 2, sz * (d / 2 - 0.06)]} c={c} />))}
  </>
)
/** Open shelves: `n` boards in a frame, the boards at the heights returned. */
const shelfYs = (n: number, h: number) => Array.from({ length: n }, (_, k) => 0.12 + (k * (h - 0.2)) / (n - 1 || 1))
const Shelves = ({ w = 1.2, d = 0.4, h = 1.4, n = 3, c = WOOD }: { w?: number; d?: number; h?: number; n?: number; c?: string }) => (
  <>
    {[-1, 1].map((sx) => <Box key={sx} s={[0.05, h, d]} at={[sx * (w / 2 - 0.025), h / 2, 0]} c={c} />)}
    <Box s={[w, h, 0.03]} at={[0, h / 2, -d / 2 + 0.015]} c={c} />
    {shelfYs(n, h).map((y) => <Box key={y} s={[w, 0.04, d]} at={[0, y, 0]} c={c} />)}
  </>
)
/** A row of `n` things across `w`, each drawn by `f` at its x. */
const row = (n: number, w: number, f: (x: number, k: number) => ReactNode) => Array.from({ length: n }, (_, k) => f(-w / 2 + (w * (k + 0.5)) / n, k))

const Jar = ({ at: [x, y, z], c, lid }: { at: [number, number, number]; c: string; lid: string }) => (
  <><Cyl s={[0.13, 0.18, 0.13]} at={[x, y + 0.09, z]} c={c} /><Cyl s={[0.14, 0.04, 0.14]} at={[x, y + 0.2, z]} c={lid} /></>
)
const Book = ({ at: [x, y, z], c, w = 0.04, h = 0.26, ry = 0 }: { at: [number, number, number]; c: string; w?: number; h?: number; ry?: number }) => <Box s={[w, h, 0.2]} at={[x, y + h / 2, z]} rotation-y={ry} c={c} />
const Gift = ({ at: [x, y, z], s, c, r }: { at: [number, number, number]; s: number; c: string; r: string }) => (
  <>
    <Box s={[s, s * 0.8, s]} at={[x, y + s * 0.4, z]} c={c} />
    <Box s={[s + 0.01, s * 0.8 + 0.01, s * 0.16]} at={[x, y + s * 0.4, z]} c={r} />
    <Box s={[s * 0.16, s * 0.8 + 0.01, s + 0.01]} at={[x, y + s * 0.4, z]} c={r} />
    <Ball s={[s * 0.35, s * 0.25, s * 0.35]} at={[x, y + s * 0.85, z]} c={r} />
  </>
)
const Shoe = ({ at: [x, y, z], c }: { at: [number, number, number]; c: string }) => (
  <><Box s={[0.1, 0.03, 0.26]} at={[x, y + 0.015, z]} c={WHITE} /><Box s={[0.1, 0.08, 0.2]} at={[x, y + 0.07, z - 0.02]} c={c} /><Box s={[0.09, 0.06, 0.08]} at={[x, y + 0.05, z + 0.08]} c={c} /></>
)
const Pot = ({ at: [x, y, z], s = 1, leaf = '#3b9460', bloom }: { at: [number, number, number]; s?: number; leaf?: string; bloom?: string }) => (
  <>
    <Cyl s={[0.22 * s, 0.2 * s, 0.22 * s]} at={[x, y + 0.1 * s, z]} c="#b5652d" />
    <Ball s={[0.3 * s, 0.26 * s, 0.3 * s]} at={[x, y + 0.27 * s, z]} c={leaf} />
    {bloom && [0, 1, 2].map((k) => <Ball key={k} s={[0.08 * s, 0.08 * s, 0.08 * s]} at={[x + Math.cos(k * 2.1) * 0.09 * s, y + 0.37 * s, z + Math.sin(k * 2.1) * 0.09 * s]} c={bloom} glow={0.2} />)}
  </>
)
const Teddy = ({ s = 1, c = '#a0673a' }: { s?: number; c?: string }) => (
  <>
    <Ball s={[0.34 * s, 0.38 * s, 0.3 * s]} at={[0, 0.19 * s, 0]} c={c} />
    <Ball s={[0.26 * s, 0.24 * s, 0.24 * s]} at={[0, 0.48 * s, 0]} c={c} />
    {[-1, 1].map((sx) => <Ball key={sx} s={[0.1 * s, 0.1 * s, 0.06 * s]} at={[sx * 0.1 * s, 0.6 * s, 0]} c={c} />)}
    <Ball s={[0.1 * s, 0.07 * s, 0.06 * s]} at={[0, 0.45 * s, 0.11 * s]} c="#e8c9a0" />
    {[-1, 1].map((sx) => <Ball key={`e${sx}`} s={[0.03 * s, 0.03 * s, 0.03 * s]} at={[sx * 0.05 * s, 0.51 * s, 0.11 * s]} c="#1d2230" />)}
    {[-1, 1].map((sx) => <Ball key={`a${sx}`} s={[0.1 * s, 0.2 * s, 0.1 * s]} at={[sx * 0.18 * s, 0.22 * s, 0.04 * s]} c={c} />)}
  </>
)

const LOOKS: Record<GoodsKit, Look> = {
  food: {
    top: (c, i) => i ? (
      <>{[0, 1].map((k) => <Cyl key={k} s={[0.34, 0.1, 0.34]} at={[0, 0.05 + k * 0.1, 0]} c={k ? '#d8b77c' : '#c9a46a'} />)}<Cyl s={[0.36, 0.04, 0.36]} at={[0, 0.22, 0]} c="#b08d55" /><Cyl s={[0.24, 0.1, 0.24]} at={[0.3, 0.05, 0.12]} c={c} /><Ball s={[0.2, 0.06, 0.2]} at={[0.3, 0.1, 0.12]} c="#f0c27a" /></>
    ) : (
      <><Cyl s={[0.44, 0.03, 0.44]} at={[0, 0.015, 0]} c={WHITE} />{[0, 1, 2, 3, 4].map((k) => <Ball key={k} s={[0.1, 0.08, 0.1]} at={[Math.cos(k * 1.26) * 0.12, 0.06, Math.sin(k * 1.26) * 0.12]} c="#f5ead6" />)}<Cyl s={[0.08, 0.06, 0.08]} at={[0.26, 0.03, 0.12]} c="#c0392b" /></>
    ),
    floor: (c) => (
      <><Table /><Cyl s={[0.5, 0.38, 0.5]} at={[-0.25, 0.99, 0]} c="#4a4f5a" /><Cyl s={[0.52, 0.04, 0.52]} at={[-0.25, 1.2, 0]} c="#5f6470" /><Ball s={[0.08, 0.06, 0.08]} at={[-0.25, 1.24, 0]} c={DARK} />
        <Box s={[0.5, 0.7, 0.04]} at={[0.3, 1.15, -0.15]} rotation-x={-0.15} c="#1d2a24" /><Box s={[0.54, 0.74, 0.03]} at={[0.3, 1.15, -0.17]} rotation-x={-0.15} c={c} />
        {[0, 1, 2].map((k) => <Box key={k} s={[0.36 - k * 0.06, 0.03, 0.01]} at={[0.3, 1.35 - k * 0.15, -0.12 + k * 0.022]} rotation-x={-0.15} c="#e8eef2" glow={0.2} />)}</>
    ),
  },
  bakery: {
    top: (c, i) => i ? (
      <>{[0, 1, 2].map((k) => <Ball key={k} s={[0.3, 0.14, 0.15]} at={[-0.2 + k * 0.2, 0.07, k % 2 ? 0.1 : -0.05]} rotation-y={0.4} c={k === 1 ? '#a0612f' : '#c98a4b'} />)}<Box s={[0.6, 0.03, 0.4]} at={[0, 0.0, 0.02]} c="#c9a46a" /></>
    ) : (
      <><Cyl s={[0.1, 0.12, 0.1]} at={[0, 0.06, 0]} c={WHITE} /><Cyl s={[0.4, 0.03, 0.4]} at={[0, 0.13, 0]} c={WHITE} /><Cyl s={[0.36, 0.14, 0.36]} at={[0, 0.21, 0]} c="#f3d9b1" /><Cyl s={[0.37, 0.03, 0.37]} at={[0, 0.27, 0]} c={c} /><Cyl s={[0.26, 0.11, 0.26]} at={[0, 0.34, 0]} c="#fbe9d0" />{[0, 1, 2, 3].map((k) => <Ball key={k} s={[0.05, 0.05, 0.05]} at={[Math.cos(k * 1.57) * 0.09, 0.41, Math.sin(k * 1.57) * 0.09]} c="#c0182b" />)}</>
    ),
    floor: (c) => (
      <><Box s={[1.1, 0.7, 0.6]} at={[0, 0.35, 0]} c={WHITE} /><Box s={[1.12, 0.08, 0.62]} at={[0, 0.66, 0]} c={c} />
        {[0, 1].map((t) => <group key={t}><Box s={[1 - t * 0.3, 0.03, 0.5 - t * 0.12]} at={[0, 0.8 + t * 0.3, -t * 0.04]} c="#e8e0d0" /><Cyl s={[0.03, 0.3, 0.03]} at={[0, 0.85 + t * 0.3, -t * 0.04]} c="#c8c0b0" />
          {row(4 - t, 0.85 - t * 0.3, (x, k) => <group key={k}><Cyl s={[0.13, 0.08, 0.13]} at={[x, 0.86 + t * 0.3, -t * 0.04]} c="#e8b96a" /><Ball s={[0.14, 0.1, 0.14]} at={[x, 0.93 + t * 0.3, -t * 0.04]} c={hue(k + t * 3)} /></group>)}</group>)}</>
    ),
  },
  drinks: {
    top: (c, i) => i ? (
      <>{row(3, 0.6, (x, k) => <group key={k}><Cyl s={[0.1, 0.13, 0.1]} at={[x, 0.065, 0]} c={WHITE} /><Cyl s={[0.105, 0.03, 0.105]} at={[x, 0.08, 0]} c={c} /></group>)}<Cyl s={[0.1, 0.2, 0.1]} at={[0.05, 0.1, -0.15]} c="#e9a23b" /><Cyl s={[0.03, 0.08, 0.03]} at={[0.07, 0.24, -0.15]} c="#ff5d8f" /></>
    ) : (
      <><Box s={[0.34, 0.36, 0.26]} at={[0, 0.18, -0.02]} c={DARK} /><Box s={[0.3, 0.06, 0.2]} at={[0, 0.39, -0.02]} c="#c8ccd4" /><Cyl s={[0.04, 0.08, 0.04]} at={[0, 0.2, 0.12]} c="#c8ccd4" /><Cyl s={[0.1, 0.1, 0.1]} at={[0, 0.05, 0.14]} c={WHITE} /><Ball s={[0.04, 0.04, 0.04]} at={[0.12, 0.3, 0.12]} c="#ff5a3c" glow={1} /></>
    ),
    floor: (c) => (
      <><Box s={[0.9, 1.55, 0.7]} at={[0, 0.775, -0.05]} c="#e9eef2" /><Box s={[0.78, 1.2, 0.02]} at={[0, 0.85, 0.31]} c="#bfe6ff" glow={0.45} /><Box s={[0.92, 0.22, 0.04]} at={[0, 1.6, 0.3]} c={c} glow={0.3} />
        {[0, 1, 2].map((r) => row(4, 0.66, (x, k) => <Cyl key={`${r}${k}`} s={[0.08, 0.24, 0.08]} at={[x, 0.42 + r * 0.38, 0.34]} c={hue(k + r * 2)} />))}</>
    ),
  },
  sweets: {
    top: (c, i) => i ? (
      <><Cyl s={[0.3, 0.32, 0.3]} at={[0, 0.16, 0]} c="#e8f4ff" glow={0.1} /><Cyl s={[0.24, 0.05, 0.24]} at={[0, 0.34, 0]} c={c} />{[0, 1, 2, 3, 4, 5].map((k) => <Ball key={k} s={[0.07, 0.07, 0.07]} at={[Math.cos(k) * 0.1, 0.06 + (k % 3) * 0.08, 0.13]} c={hue(k)} />)}</>
    ) : (
      <><Box s={[0.5, 0.08, 0.22]} at={[0, 0.04, 0]} c={c} />{row(3, 0.45, (x, k) => <group key={k}><Cone s={[0.1, 0.22, 0.1]} at={[x, 0.17, 0]} rotation-x={Math.PI} c="#d9a35b" /><Ball s={[0.13, 0.12, 0.13]} at={[x, 0.31, 0]} c={['#ffd6e0', '#7a4a2e', '#c8f2d0'][k]} /></group>)}</>
    ),
    floor: (c) => (
      <><Box s={[1.1, 0.75, 0.6]} at={[0, 0.375, 0]} c={WHITE} />{row(5, 1.1, (x, k) => <Box key={k} s={[0.11, 0.75, 0.01]} at={[x, 0.375, 0.305]} c={k % 2 ? c : WHITE} />)}
        <Box s={[1.04, 0.06, 0.54]} at={[0, 0.78, 0]} c="#e8e0d0" />{[0, 1].flatMap((r) => row(6, 0.9, (x, k) => <Ball key={`${r}${k}`} s={[0.1, 0.1, 0.1]} at={[x, 0.86, -0.12 + r * 0.24]} c={hue(k + r)} glow={0.1} />))}
        <Cyl s={[0.04, 1.0, 0.04]} at={[0.45, 1.3, -0.2]} c="#c8ccd4" /><Cone s={[1.0, 0.35, 1.0]} at={[0.45, 1.85, -0.2]} c={c} /><Cone s={[1.02, 0.12, 1.02]} at={[0.45, 1.72, -0.2]} c={WHITE} /></>
    ),
  },
  jars: {
    top: (c, i) => <>{row(3, 0.6, (x, k) => <Jar key={k} at={[x, 0, k % 2 ? 0.08 : -0.06]} c={['#c0392b', '#e67e22', '#a0612f', '#f1c40f', '#6a994e', '#7a2e2e'][k + i * 3]} lid={c} />)}</>,
    floor: (c) => <><Shelves />{shelfYs(3, 1.4).flatMap((y, r) => row(5, 1.0, (x, k) => <Jar key={`${r}${k}`} at={[x, y + 0.02, 0.02]} c={['#c0392b', '#e67e22', '#f1c40f', '#6a994e', '#a0612f'][(k + r) % 5]} lid={k % 2 ? c : GOLD} />))}</>,
  },
  produce: {
    top: (c, i) => (
      <><Box s={[0.56, 0.16, 0.36]} at={[0, 0.08, 0]} c="#b7834f" /><Box s={[0.58, 0.04, 0.38]} at={[0, 0.14, 0]} c="#9c6a3a" />
        {[0, 1].flatMap((r) => row(4, 0.46, (x, k) => <Ball key={`${r}${k}`} s={[0.12, 0.12, 0.12]} at={[x, 0.2, -0.08 + r * 0.16]} c={i ? ['#ff8c1a', '#ffa733'][(k + r) % 2] : ['#d62828', '#b5171e', '#6ab04c'][(k + r) % 3]} />))}
        <Box s={[0.16, 0.08, 0.04]} at={[0, 0.12, 0.19]} c={c} /></>
    ),
    floor: () => (
      <>{[0, 1, 2].map((t) => <group key={t}><Box s={[1.1, 0.25, 0.42]} at={[0, 0.2 + t * 0.35, -t * 0.25 + 0.2]} rotation-x={-0.2} c="#b7834f" />
        {row(6, 0.95, (x, k) => t === 2 ? <Cone key={k} s={[0.16, 0.24, 0.16]} at={[x, 0.95, -0.28]} c={k % 2 ? '#3b9460' : '#6ab04c'} /> : <Ball key={k} s={[0.14, 0.14, 0.14]} at={[x, 0.38 + t * 0.35, -t * 0.25 + 0.22]} c={t ? ['#ffd166', '#ffb703'][k % 2] : ['#d62828', '#ff8c1a', '#8338ec'][k % 3]} />)}</group>)}</>
    ),
  },
  clothes: {
    top: (c, i) => <>{[0, 1, 2, 3].map((k) => <Box key={k} s={[0.42 - k * 0.02, 0.06, 0.3]} at={[i ? 0.05 : -0.05, 0.03 + k * 0.06, 0]} rotation-y={(k % 2 ? 0.08 : -0.05)} c={k === 1 ? c : hue(k * 2 + i)} />)}</>,
    floor: (c) => (
      <>{[-1, 1].map((sx) => <group key={sx}><Box s={[0.08, 0.04, 0.5]} at={[sx * 0.6, 0.02, 0]} c={DARK} /><Cyl s={[0.04, 1.5, 0.04]} at={[sx * 0.6, 0.77, 0]} c="#c8ccd4" /></group>)}<Cyl s={[0.035, 1.24, 0.035]} at={[0, 1.5, 0]} rotation-z={Math.PI / 2} c="#c8ccd4" />
        {row(6, 1.05, (x, k) => <group key={k}><Box s={[0.07, 0.55, 0.4]} at={[x, 1.18, 0]} c={k === 2 ? c : hue(k * 3)} /><Box s={[0.07, 0.12, 0.62]} at={[x, 1.4, 0]} c={k === 2 ? c : hue(k * 3)} /><Cyl s={[0.012, 0.08, 0.012]} at={[x, 1.49, 0]} c={DARK} /></group>)}</>
    ),
  },
  puan: {
    top: (c, i) => <>{[0, 1, 2].map((k) => <group key={k}><Box s={[0.44, 0.07, 0.32]} at={[0, 0.035 + k * 0.075, 0]} c={['#121212', '#7a1020', '#14532d'][(k + i) % 3]} />{[-0.1, 0, 0.1].map((z) => <Box key={z} s={[0.45, 0.072, 0.025]} at={[0, 0.035 + k * 0.075, z]} c={z ? '#e5383b' : k % 2 ? GOLD : c} />)}</group>)}</>,
    floor: (c) => (
      <>{[-1, 1].map((sx) => <Box key={sx} s={[0.07, 1.6, 0.07]} at={[sx * 0.6, 0.8, 0]} c={WOOD} />)}<Box s={[1.3, 0.06, 0.08]} at={[0, 1.58, 0]} c={WOOD} />
        <Box s={[1.08, 1.1, 0.02]} at={[0, 0.98, 0]} c="#121212" />
        {Array.from({ length: 9 }, (_, k) => <Box key={k} s={[1.08, k % 3 === 1 ? 0.1 : 0.03, 0.025]} at={[0, 0.5 + k * 0.12, 0.002]} c={k % 3 === 1 ? '#e5383b' : k % 2 ? '#2e7d32' : GOLD} />)}
        {row(5, 1.0, (x, k) => <Box key={`d${k}`} s={[0.06, 0.06, 0.03]} at={[x, 0.98, 0.006]} rotation-z={Math.PI / 4} c={k % 2 ? WHITE : c} />)}
        {row(10, 1.06, (x, k) => <Box key={`f${k}`} s={[0.02, 0.1, 0.02]} at={[x, 0.39, 0]} c="#e5383b" />)}</>
    ),
  },
  shoes: {
    top: (c, i) => <><Shoe at={[-0.12, 0, 0]} c={i ? '#3a86ff' : c} /><Shoe at={[0.0, 0, 0.02]} c={i ? '#3a86ff' : c} /><Shoe at={[0.18, 0, -0.05]} c={i ? WHITE : '#1d2230'} /><Shoe at={[0.3, 0, -0.03]} c={i ? WHITE : '#1d2230'} /></>,
    floor: (c) => (
      <>{[-1, 1].map((sx) => <Box key={sx} s={[0.05, 1.3, 0.5]} at={[sx * 0.58, 0.65, 0]} c={WOOD} />)}
        {[0, 1, 2, 3].map((t) => <group key={t}><Box s={[1.16, 0.03, 0.42]} at={[0, 0.15 + t * 0.32, 0]} rotation-x={0.3} c="#a87b56" />
          {row(3, 1.0, (x, k) => <group key={k}><Shoe at={[x - 0.06, 0.18 + t * 0.32, 0]} c={k + t === 3 ? c : hue(k * 2 + t)} /><Shoe at={[x + 0.06, 0.18 + t * 0.32, 0]} c={k + t === 3 ? c : hue(k * 2 + t)} /></group>)}</group>)}</>
    ),
  },
  bags: {
    top: (c, i) => (
      <><Box s={[0.32, 0.24, 0.14]} at={[-0.12, 0.12, 0]} c={i ? '#7a4a2e' : c} /><Box s={[0.03, 0.12, 0.03]} at={[-0.22, 0.29, 0]} c={DARK} /><Box s={[0.03, 0.12, 0.03]} at={[-0.02, 0.29, 0]} c={DARK} /><Box s={[0.23, 0.03, 0.03]} at={[-0.12, 0.35, 0]} c={DARK} /><Box s={[0.05, 0.04, 0.01]} at={[-0.12, 0.18, 0.075]} c={GOLD} />
        <Box s={[0.2, 0.12, 0.04]} at={[0.22, 0.06, 0.05]} c={i ? c : '#1d2230'} /><Box s={[0.2, 0.02, 0.041]} at={[0.22, 0.09, 0.05]} c={GOLD} /></>
    ),
    floor: (c) => (
      <><Box s={[0.3, 0.04, 0.3]} at={[0, 0.02, 0]} c={DARK} /><Cyl s={[0.05, 1.6, 0.05]} at={[0, 0.8, 0]} c="#c8ccd4" />
        {[0, 1, 2, 3].map((k) => { const a = k * 1.57 + 0.4; const x = Math.cos(a) * 0.3; const z = Math.sin(a) * 0.3; const y = k % 2 ? 1.05 : 1.35
          return <group key={k}><Cyl s={[0.02, 0.32, 0.02]} at={[x / 2, y + 0.18, z / 2]} rotation-z={Math.atan2(x, 0.3)} c="#c8ccd4" /><Box s={[0.3, 0.26, 0.14]} at={[x, y, z]} rotation-y={-a} c={k ? hue(k * 3) : c} /></group> })}
        <Box s={[0.36, 0.48, 0.2]} at={[0.45, 0.24, 0.1]} c="#2b4d7a" /><Ball s={[0.36, 0.2, 0.2]} at={[0.45, 0.48, 0.1]} c="#2b4d7a" /><Box s={[0.26, 0.18, 0.06]} at={[0.45, 0.18, 0.22]} c={c} /></>
    ),
  },
  jewels: {
    top: (c, i) => (
      <><Box s={[0.6, 0.1, 0.36]} at={[0, 0.05, 0]} c={DARK} /><Box s={[0.56, 0.02, 0.32]} at={[0, 0.11, 0]} c={i ? '#1f3a5b' : '#5b1f3a'} />
        {row(4, 0.46, (x, k) => <group key={k}><Cyl s={[0.06, 0.015, 0.06]} at={[x, 0.13, -0.06]} c={k % 2 ? '#d8dde6' : GOLD} /><Ball s={[0.025, 0.025, 0.025]} at={[x, 0.15, -0.06]} c={hue(k * 2 + i)} glow={0.8} /></group>)}
        {[-0.15, 0.15].map((x) => <group key={x}><Cone s={[0.1, 0.2, 0.06]} at={[x, 0.21, 0.08]} c="#1d2230" /><Ball s={[0.04, 0.04, 0.04]} at={[x, 0.2, 0.115]} c={c} glow={0.6} /></group>)}</>
    ),
    floor: (c) => (
      <>{[[-0.3, 1.0], [0.35, 0.75]].map(([x, h]) => <group key={x}><Box s={[0.46, h, 0.46]} at={[x, h / 2, 0]} c={WHITE} /><Box s={[0.5, 0.05, 0.5]} at={[x, h + 0.025, 0]} c={c} />
          <Cone s={[0.24, 0.36, 0.16]} at={[x, h + 0.23, 0]} c="#1d2230" /><Ball s={[0.14, 0.18, 0.14]} at={[x, h + 0.47, 0]} c="#1d2230" />
          {[0, 1, 2, 3, 4].map((k) => <Ball key={k} s={[0.035, 0.035, 0.035]} at={[x + Math.cos(Math.PI * (0.15 + k * 0.175)) * 0.1, h + 0.25 - Math.sin(Math.PI * (0.15 + k * 0.175)) * 0.06, 0.085]} c={k === 2 ? '#e5383b' : GOLD} glow={0.8} />)}</group>)}</>
    ),
  },
  beauty: {
    top: (c, i) => (
      <>{row(4, 0.5, (x, k) => <group key={k}><Cyl s={[0.05, 0.12, 0.05]} at={[x, 0.06, 0.08]} c={i ? WHITE : '#1d2230'} /><Cyl s={[0.035, 0.05, 0.035]} at={[x, 0.145, 0.08]} c={['#e5383b', '#ff5d8f', '#b5171e', c][k]} /></group>)}
        <Cyl s={[0.12, 0.2, 0.08]} at={[-0.12, 0.1, -0.1]} c="#ffd6e0" /><Box s={[0.05, 0.05, 0.05]} at={[-0.12, 0.23, -0.1]} c={GOLD} /><Cyl s={[0.26, 0.02, 0.26]} at={[0.16, 0.16, -0.12]} rotation-x={Math.PI / 2 - 0.3} c="#dfe8f0" glow={0.35} /><Cyl s={[0.04, 0.12, 0.04]} at={[0.16, 0.04, -0.12]} c={GOLD} /></>
    ),
    floor: (c) => (
      <><Table w={1.1} d={0.5} h={0.75} c={WHITE} /><Box s={[0.9, 0.8, 0.04]} at={[0, 1.2, -0.2]} c={c} /><Box s={[0.76, 0.66, 0.02]} at={[0, 1.2, -0.17]} c="#dfe8f0" glow={0.3} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = (k / 7) * Math.PI; return <Ball key={k} s={[0.06, 0.06, 0.06]} at={[Math.cos(a) * 0.44, 1.2 + Math.sin(a) * 0.36, -0.15]} c="#fff3d6" glow={1} /> })}
        {row(5, 0.8, (x, k) => <Cyl key={`b${k}`} s={[0.07, 0.14 + (k % 3) * 0.04, 0.07]} at={[x, 0.82, 0.08]} c={hue(k + 5)} />)}</>
    ),
  },
  tech: {
    top: (c, i) => i ? (
      <><Box s={[0.36, 0.02, 0.26]} at={[0, 0.01, 0.05]} c="#c8ccd4" /><Box s={[0.36, 0.24, 0.015]} at={[0, 0.13, -0.08]} rotation-x={-0.25} c="#c8ccd4" /><Box s={[0.32, 0.2, 0.005]} at={[0, 0.13, -0.07]} rotation-x={-0.25} c="#6fb7ff" glow={0.7} />
        <Ball s={[0.09, 0.11, 0.07]} at={[0.27, 0.06, 0.08]} c={c} /><Ball s={[0.09, 0.11, 0.07]} at={[0.27, 0.06, -0.07]} c={c} /><Box s={[0.03, 0.03, 0.17]} at={[0.27, 0.13, 0]} c={DARK} /></>
    ) : (
      <>{row(3, 0.54, (x, k) => <group key={k}><Box s={[0.1, 0.05, 0.08]} at={[x, 0.025, 0.02]} c={DARK} /><Box s={[0.12, 0.24, 0.012]} at={[x, 0.15, -0.01]} rotation-x={-0.25} c="#1d2230" /><Box s={[0.105, 0.21, 0.004]} at={[x, 0.15, -0.002]} rotation-x={-0.25} c={hue(k * 2 + 3)} glow={0.7} /></group>)}<Box s={[0.6, 0.02, 0.05]} at={[0, 0.06, 0.08]} c={c} /></>
    ),
    floor: (c) => (
      <><Box s={[1.2, 0.45, 0.45]} at={[0, 0.225, 0]} c={DARK} /><Box s={[1.22, 0.04, 0.47]} at={[0, 0.47, 0]} c={c} /><Box s={[0.3, 0.06, 0.2]} at={[-0.35, 0.52, 0.05]} c="#1d2230" /><Ball s={[0.04, 0.02, 0.04]} at={[-0.28, 0.55, 0.12]} c="#06d6a0" glow={1} />
        <Box s={[0.1, 0.25, 0.08]} at={[0, 0.6, -0.1]} c="#1d2230" /><Box s={[1.25, 0.72, 0.05]} at={[0, 1.08, -0.1]} c="#111318" /><Box s={[1.17, 0.64, 0.01]} at={[0, 1.08, -0.07]} c="#3a86ff" glow={0.6} />
        <Box s={[0.5, 0.25, 0.005]} at={[-0.2, 1.12, -0.06]} c="#ff5d8f" glow={0.7} /><Ball s={[0.22, 0.22, 0.005]} at={[0.3, 1.02, -0.06]} c={GOLD} glow={0.8} /></>
    ),
  },
  home: {
    top: (c, i) => i ? (
      <><Cyl s={[0.16, 0.24, 0.16]} at={[0, 0.12, 0]} c={c} /><Cyl s={[0.08, 0.06, 0.08]} at={[0, 0.27, 0]} c={c} />{[0, 1, 2].map((k) => <group key={k}><Cyl s={[0.012, 0.22, 0.012]} at={[Math.cos(k * 2.1) * 0.03, 0.38, Math.sin(k * 2.1) * 0.03]} rotation-z={(k - 1) * 0.25} c="#3b9460" /><Ball s={[0.08, 0.08, 0.08]} at={[(k - 1) * 0.06, 0.5, Math.sin(k * 2.1) * 0.03]} c={hue(k * 3)} /></group>)}</>
    ) : (
      <><Cyl s={[0.18, 0.04, 0.18]} at={[0, 0.02, 0]} c={DARK} /><Cyl s={[0.025, 0.34, 0.025]} at={[0, 0.19, 0]} c={GOLD} /><Cyl s={[0.3, 0.2, 0.3]} at={[0, 0.42, 0]} c="#fff3d6" glow={0.8} /><Box s={[0.2, 0.06, 0.14]} at={[0.25, 0.03, 0.05]} c={c} /></>
    ),
    floor: (c) => (
      <><Box s={[0.8, 0.4, 0.7]} at={[0, 0.2, 0]} c={c} /><Box s={[0.8, 0.6, 0.18]} at={[0, 0.6, -0.26]} c={c} />{[-1, 1].map((sx) => <Box key={sx} s={[0.14, 0.55, 0.7]} at={[sx * 0.4, 0.28, 0]} c={c} />)}
        <Box s={[0.6, 0.1, 0.5]} at={[0, 0.45, 0.04]} c="#efe9dd" /><Box s={[0.34, 0.3, 0.1]} at={[0.12, 0.65, -0.1]} rotation-z={0.15} c={GOLD} />
        <Cyl s={[0.36, 0.5, 0.36]} at={[0.68, 0.25, 0.1]} c={WOOD} /><Cyl s={[0.05, 0.3, 0.05]} at={[0.68, 0.65, 0.1]} c={GOLD} /><Cone s={[0.3, 0.24, 0.3]} at={[0.68, 0.88, 0.1]} c="#fff3d6" glow={0.8} /></>
    ),
  },
  tools: {
    top: (c, i) => i ? (
      <>{row(3, 0.5, (x, k) => <group key={k}><Cyl s={[0.14, 0.16, 0.14]} at={[x, 0.08, 0]} c="#c8ccd4" /><Cyl s={[0.145, 0.06, 0.145]} at={[x, 0.08, 0]} c={hue(k * 3 + 1)} /></group>)}</>
    ) : (
      <><Box s={[0.4, 0.16, 0.2]} at={[0, 0.08, 0]} c={c} /><Box s={[0.2, 0.03, 0.03]} at={[0, 0.2, 0]} c={DARK} />{[-1, 1].map((sx) => <Box key={sx} s={[0.03, 0.05, 0.03]} at={[sx * 0.09, 0.17, 0]} c={DARK} />)}<Cyl s={[0.03, 0.26, 0.03]} at={[0.3, 0.015, 0.1]} rotation-z={Math.PI / 2} c={WOOD} /><Box s={[0.05, 0.05, 0.1]} at={[0.43, 0.03, 0.1]} c="#6c7380" /></>
    ),
    floor: (c) => (
      <><Box s={[1.2, 1.2, 0.04]} at={[0, 0.85, -0.2]} c="#c9a46a" />{[-1, 1].map((sx) => <Box key={sx} s={[0.06, 1.5, 0.06]} at={[sx * 0.62, 0.75, -0.2]} c={DARK} />)}
        <Box s={[0.05, 0.4, 0.03]} at={[-0.4, 1.1, -0.16]} c={WOOD} /><Box s={[0.2, 0.08, 0.05]} at={[-0.4, 1.3, -0.16]} c="#6c7380" />
        <Box s={[0.04, 0.36, 0.02]} at={[-0.15, 1.1, -0.16]} rotation-z={0.3} c="#c8ccd4" /><Box s={[0.18, 0.04, 0.02]} at={[0.1, 1.25, -0.16]} c={c} /><Box s={[0.04, 0.3, 0.02]} at={[0.1, 1.1, -0.16]} c="#c8ccd4" />
        <Box s={[0.3, 0.12, 0.03]} at={[0.38, 1.2, -0.16]} c="#ffb703" /><Box s={[0.06, 0.16, 0.03]} at={[0.3, 1.08, -0.16]} c="#ffb703" />
        {[0, 1, 2].map((k) => <Cyl key={k} s={[0.26, 0.28, 0.26]} at={[-0.35 + k * 0.33, 0.14 + (k === 1 ? 0.28 : 0), 0.05]} c={hue(k * 2)} />)}<Cyl s={[0.26, 0.28, 0.26]} at={[-0.02, 0.14, 0.05]} c="#c8ccd4" /></>
    ),
  },
  plants: {
    top: (c, i) => i ? (
      <><Cone s={[0.24, 0.3, 0.24]} at={[0, 0.15, 0]} rotation-x={Math.PI} c={c} />{[0, 1, 2, 3, 4, 5].map((k) => <Ball key={k} s={[0.1, 0.1, 0.1]} at={[Math.cos(k) * 0.07, 0.33 + (k % 2) * 0.05, Math.sin(k) * 0.07]} c={['#ff5d8f', '#ffd166', '#e5383b', WHITE][k % 4]} />)}</>
    ) : (
      <><Pot at={[-0.14, 0, 0]} s={0.8} /><Pot at={[0.16, 0, 0.04]} s={0.7} leaf="#6ab04c" bloom={c} /></>
    ),
    floor: (c) => (
      <>{[0, 1, 2].map((t) => <Box key={t} s={[1.1 - t * 0.25, 0.04, 0.36]} at={[0, 0.25 + t * 0.4, 0.2 - t * 0.2]} c={WOOD} />)}{[-1, 1].map((sx) => <Box key={sx} s={[0.05, 1.1, 0.05]} at={[sx * 0.52, 0.55, 0]} c={WOOD} />)}
        {row(3, 0.9, (x, k) => <Pot key={`a${k}`} at={[x, 0.27, 0.2]} s={1} bloom={k === 1 ? c : undefined} />)}{row(2, 0.6, (x, k) => <Pot key={`b${k}`} at={[x, 0.67, 0]} s={0.9} leaf="#2f7a4f" bloom={k ? '#ff5d8f' : undefined} />)}
        <Pot at={[0, 1.07, -0.2]} s={0.9} leaf="#6ab04c" bloom={GOLD} />
        <Cyl s={[0.4, 0.36, 0.4]} at={[0.75, 0.18, 0.3]} c="#b5652d" /><Cone s={[0.6, 0.9, 0.6]} at={[0.75, 0.8, 0.3]} c="#2f7a4f" /></>
    ),
  },
  books: {
    top: (c, i) => (
      <>{[0, 1, 2, 3].map((k) => <Box key={k} s={[0.3, 0.05, 0.22]} at={[-0.12, 0.025 + k * 0.05, 0]} rotation-y={(k % 2 ? 0.1 : -0.12) + i * 0.2} c={k === 2 ? c : hue(k * 3 + i)} />)}
        <Box s={[0.34, 0.02, 0.24]} at={[0.2, 0.03, 0.05]} rotation-x={-0.2} c={WHITE} /><Box s={[0.01, 0.025, 0.24]} at={[0.2, 0.04, 0.05]} c={c} /></>
    ),
    floor: (c) => <><Shelves h={1.5} n={4} d={0.32} />{shelfYs(4, 1.5).slice(0, 3).flatMap((y, r) => row(14, 1.06, (x, k) => <Book key={`${r}${k}`} at={[x, y + 0.02, 0.02]} c={(k + r) % 7 === 3 ? c : hue(k * 5 + r * 3)} h={0.22 + ((k * 7 + r) % 4) * 0.03} w={0.06} />))}</>,
  },
  toys: {
    top: (c, i) => i ? <group position={[0, 0, 0]}><Teddy s={0.6} c={'#a0673a'} /><Ball s={[0.16, 0.16, 0.16]} at={[0.28, 0.08, 0.05]} c={c} /></group> : (
      <>{[[0, 0], [0.13, 0], [0.065, 1], [0.27, 0]].map(([x, y], k) => <Box key={k} s={[0.12, 0.12, 0.12]} at={[x - 0.12, 0.06 + y * 0.12, 0]} c={hue(k * 2)} />)}<Cone s={[0.12, 0.12, 0.12]} at={[-0.055, 0.3, 0]} c={c} /><Ball s={[0.14, 0.14, 0.14]} at={[0.3, 0.07, 0.06]} c="#ffd166" /></>
    ),
    floor: (c) => (
      <><group position={[-0.25, 0, 0]}><Teddy s={1.8} c="#b07a48" /></group><Box s={[0.12, 0.12, 0.02]} at={[-0.25, 0.55, 0.28]} rotation-z={Math.PI / 4} c={c} />
        <Gift at={[0.45, 0, 0]} s={0.4} c="#3a86ff" r={GOLD} /><Box s={[0.3, 0.3, 0.3]} at={[0.45, 0.47, 0]} rotation-y={0.4} c="#ff9f1c" /><Ball s={[0.22, 0.22, 0.22]} at={[0.6, 0.11, 0.35]} c="#e5383b" /></>
    ),
  },
  music: {
    top: (c, i) => i ? (
      <>{[-1, 1].map((sx) => <group key={sx}><Ball s={[0.1, 0.12, 0.1]} at={[sx * 0.1, 0.12, 0]} c={sx > 0 ? c : '#ff9f1c'} /><Cyl s={[0.025, 0.12, 0.025]} at={[sx * 0.1, 0.03, 0]} c={WOOD} /></group>)}<Box s={[0.2, 0.01, 0.2]} at={[0.25, 0.005, 0.05]} c="#1d2230" /></>
    ) : (
      <group rotation-y={0.5}><Ball s={[0.24, 0.05, 0.22]} at={[-0.08, 0.03, 0]} c="#c98a4b" /><Ball s={[0.18, 0.05, 0.16]} at={[0.08, 0.03, 0]} c="#c98a4b" /><Cyl s={[0.06, 0.06, 0.06]} at={[-0.06, 0.06, 0]} c={DARK} /><Box s={[0.32, 0.02, 0.04]} at={[0.3, 0.04, 0]} c={WOOD} /><Box s={[0.08, 0.02, 0.05]} at={[0.48, 0.04, 0]} c={c} /></group>
    ),
    floor: (c) => (
      <><group position={[-0.3, 0, -0.1]} rotation-x={-0.15}><Ball s={[0.46, 0.46, 0.14]} at={[0, 0.38, 0]} c="#c0602a" /><Ball s={[0.36, 0.36, 0.14]} at={[0, 0.7, 0]} c="#c0602a" /><Cyl s={[0.12, 0.02, 0.12]} at={[0, 0.58, 0.07]} rotation-x={Math.PI / 2} c={DARK} />
          <Box s={[0.07, 0.6, 0.04]} at={[0, 1.15, 0]} c="#3a2a1e" /><Box s={[0.1, 0.16, 0.04]} at={[0, 1.52, 0]} c={c} /><Box s={[0.3, 0.04, 0.2]} at={[0, 0.02, 0.1]} c={DARK} /></group>
        <Cyl s={[0.56, 0.46, 0.56]} at={[0.38, 0.23, 0.05]} c={c} /><Cyl s={[0.57, 0.02, 0.57]} at={[0.38, 0.465, 0.05]} c={WHITE} /><Cyl s={[0.58, 0.05, 0.58]} at={[0.38, 0.03, 0.05]} c={GOLD} />
        {[-1, 1].map((sx) => <Cyl key={sx} s={[0.02, 0.3, 0.02]} at={[0.38 + sx * 0.08, 0.6, 0.12]} rotation-z={sx * 0.5} c={WOOD} />)}</>
    ),
  },
  art: {
    top: (c, i) => i ? (
      <><Box s={[0.22, 0.14, 0.12]} at={[0, 0.07, 0]} c={DARK} /><Cyl s={[0.1, 0.1, 0.1]} at={[0, 0.07, 0.1]} rotation-x={Math.PI / 2} c="#1d2230" /><Cyl s={[0.07, 0.01, 0.07]} at={[0, 0.07, 0.155]} rotation-x={Math.PI / 2} c="#6fb7ff" glow={0.4} /><Box s={[0.05, 0.03, 0.04]} at={[0.07, 0.155, 0]} c={c} /></>
    ) : (
      <><Box s={[0.34, 0.26, 0.02]} at={[0, 0.17, -0.02]} rotation-x={-0.2} c={WHITE} />{[0, 1, 2].map((k) => <Ball key={k} s={[0.09, 0.07, 0.01]} at={[-0.08 + k * 0.08, 0.17 + (k % 2) * 0.05, 0.0]} rotation-x={-0.2} c={hue(k * 3 + 1)} />)}<Box s={[0.36, 0.02, 0.06]} at={[0, 0.03, 0.03]} c={c} />
        {row(3, 0.3, (x, k) => <Cyl key={`t${k}`} s={[0.03, 0.1, 0.03]} at={[x + 0.1, 0.015, 0.14]} rotation-z={Math.PI / 2} c={hue(k * 2)} />)}</>
    ),
    floor: (c) => (
      <>{[-1, 1].map((sx) => <Box key={sx} s={[0.05, 1.7, 0.05]} at={[sx * 0.3, 0.83, 0.05]} rotation-z={-sx * 0.12} c={WOOD} />)}<Box s={[0.05, 1.5, 0.05]} at={[0, 0.72, -0.25]} rotation-x={0.3} c={WOOD} /><Box s={[0.8, 0.05, 0.12]} at={[0, 0.62, 0.08]} c={WOOD} />
        <Box s={[0.84, 0.66, 0.04]} at={[0, 1.0, 0.08]} c={WHITE} /><Ball s={[0.36, 0.3, 0.01]} at={[-0.12, 1.08, 0.105]} c="#3a86ff" /><Ball s={[0.24, 0.24, 0.01]} at={[0.18, 1.12, 0.106]} c={GOLD} glow={0.3} /><Box s={[0.8, 0.12, 0.01]} at={[0, 0.76, 0.105]} c="#2e7d32" /><Ball s={[0.18, 0.14, 0.01]} at={[0.12, 0.88, 0.107]} c={c} /></>
    ),
  },
  crafts: {
    top: (c, i) => i ? (
      <><Ball s={[0.26, 0.24, 0.26]} at={[-0.1, 0.12, 0]} c="#b5652d" /><Cyl s={[0.12, 0.08, 0.12]} at={[-0.1, 0.26, 0]} c="#a0562a" /><Box s={[0.27, 0.025, 0.27]} at={[-0.1, 0.14, 0]} rotation-y={0.78} c={c} /><Ball s={[0.16, 0.14, 0.16]} at={[0.18, 0.07, 0.05]} c="#d9a06b" /></>
    ) : (
      <>{[[-0.12, 0.36], [0.2, 0.26]].map(([x, s]) => <group key={x}><Cyl s={[s, s * 0.55, s]} at={[x, s * 0.275, 0]} c="#c9a46a" />{[0.2, 0.5, 0.8].map((f) => <Cyl key={f} s={[s + 0.01, 0.02, s + 0.01]} at={[x, s * 0.55 * f, 0]} c={f === 0.5 ? c : '#8a6a3b'} />)}</group>)}</>
    ),
    floor: (c) => (
      <><group position={[-0.3, 0, 0]}><Cone s={[0.66, 0.9, 0.66]} at={[0, 0.45, 0]} rotation-x={Math.PI} c="#c9a46a" /><Cyl s={[0.68, 0.06, 0.68]} at={[0, 0.9, 0]} c="#8a6a3b" />{[0.25, 0.5, 0.7].map((f) => <Cyl key={f} s={[0.66 * f + 0.02, 0.03, 0.66 * f + 0.02]} at={[0, 0.9 * f, 0]} c={f === 0.5 ? c : '#8a6a3b'} />)}<Box s={[0.04, 0.5, 0.04]} at={[0, 1.1, -0.32]} rotation-x={0.3} c="#8a6a3b" /></group>
        <Cyl s={[0.4, 0.36, 0.4]} at={[0.45, 0.18, 0.1]} c={WOOD} /><Cyl s={[0.46, 0.04, 0.46]} at={[0.45, 0.38, 0.1]} c="#a87b56" /><Ball s={[0.3, 0.28, 0.3]} at={[0.45, 0.54, 0.1]} c="#b5652d" /><Cyl s={[0.14, 0.1, 0.14]} at={[0.45, 0.72, 0.1]} c="#a0562a" /></>
    ),
  },
  sports: {
    top: (c, i) => i ? (
      <><Cyl s={[0.03, 0.3, 0.03]} at={[0, 0.06, 0]} rotation-z={Math.PI / 2} c="#c8ccd4" />{[-1, 1].map((sx) => <Cyl key={sx} s={[0.14, 0.06, 0.14]} at={[sx * 0.13, 0.07, 0]} rotation-z={Math.PI / 2} c={c} />)}<Cyl s={[0.08, 0.22, 0.08]} at={[0.28, 0.11, 0.1]} c="#3a86ff" /></>
    ) : (
      <><Ball s={[0.22, 0.22, 0.22]} at={[-0.1, 0.11, 0]} c={WHITE} />{[0, 1, 2].map((k) => <Ball key={k} s={[0.06, 0.06, 0.03]} at={[-0.1 + (k - 1) * 0.06, 0.15 - (k % 2) * 0.05, 0.1]} c="#1d2230" />)}<Ball s={[0.22, 0.22, 0.22]} at={[0.16, 0.11, 0.04]} c="#ff7a2a" /></>
    ),
    floor: (c) => (
      <><Box s={[0.9, 0.06, 0.5]} at={[0, 0.03, 0]} c={DARK} />{[-1, 1].map((sx) => <Box key={sx} s={[0.05, 0.9, 0.05]} at={[sx * 0.43, 0.45, 0.2]} c="#c8ccd4" />)}{[0.3, 0.6, 0.9].map((y) => <Box key={y} s={[0.9, 0.03, 0.03]} at={[0, y, 0.22]} c="#c8ccd4" />)}
        {[WHITE, '#ff7a2a', '#ffd166', WHITE, '#ff7a2a', c].map((col, k) => <Ball key={k} s={[0.24, 0.24, 0.24]} at={[-0.28 + (k % 3) * 0.28, 0.18 + Math.floor(k / 3) * 0.3, 0]} c={col} />)}
        <Box s={[0.6, 0.7, 0.03]} at={[0, 1.35, -0.2]} c={c} /><Box s={[0.9, 0.2, 0.03]} at={[0, 1.6, -0.2]} c={c} /><Box s={[0.2, 0.22, 0.01]} at={[0, 1.35, -0.18]} c={WHITE} /></>
    ),
  },
  gifts: {
    top: (c, i) => <><Gift at={[-0.12, 0, 0]} s={0.24} c={i ? '#2e7d32' : c} r={GOLD} /><Gift at={[0.16, 0, 0.04]} s={0.18} c={i ? c : '#e5383b'} r={WHITE} /><Gift at={[-0.12, 0.19, 0]} s={0.13} c="#3a86ff" r={GOLD} /></>,
    floor: (c) => (
      <><Gift at={[-0.25, 0, 0]} s={0.5} c={c} r={GOLD} /><Gift at={[0.25, 0, 0.1]} s={0.36} c="#2e7d32" r="#e5383b" /><Gift at={[-0.2, 0.4, 0]} s={0.3} c="#e5383b" r={WHITE} /><Gift at={[0.55, 0, -0.2]} s={0.26} c="#8338ec" r={GOLD} />
        <group position={[0.35, 0, -0.25]}><Cyl s={[0.08, 0.2, 0.08]} at={[0, 0.1, 0]} c={WOOD} />{[0, 1, 2].map((k) => <Cone key={k} s={[0.6 - k * 0.15, 0.4, 0.6 - k * 0.15]} at={[0, 0.4 + k * 0.25, 0]} c="#2f7a4f" />)}{[0, 1, 2, 3, 4].map((k) => <Ball key={`o${k}`} s={[0.06, 0.06, 0.06]} at={[Math.cos(k * 1.3) * (0.24 - k * 0.03), 0.38 + k * 0.12, Math.sin(k * 1.3) * (0.24 - k * 0.03)]} c={hue(k)} glow={0.9} />)}<Ball s={[0.1, 0.1, 0.1]} at={[0, 1.08, 0]} c={GOLD} glow={1} /></group></>
    ),
  },
  health: {
    top: (c, i) => i ? (
      <><Box s={[0.32, 0.2, 0.14]} at={[0, 0.1, 0]} c={WHITE} /><Box s={[0.12, 0.04, 0.01]} at={[0, 0.1, 0.075]} c="#e5383b" /><Box s={[0.04, 0.12, 0.01]} at={[0, 0.1, 0.075]} c="#e5383b" /><Box s={[0.1, 0.03, 0.03]} at={[0, 0.215, 0]} c={DARK} /></>
    ) : (
      <>{row(3, 0.5, (x, k) => <group key={k}><Box s={[0.12, 0.16, 0.08]} at={[x, 0.08, -0.05]} c={WHITE} /><Box s={[0.121, 0.04, 0.081]} at={[x, 0.11, -0.05]} c={k === 1 ? c : hue(k * 3 + 3)} /></group>)}{[-0.1, 0.1].map((x) => <group key={x}><Cyl s={[0.07, 0.12, 0.07]} at={[x, 0.06, 0.1]} c="#c06a1e" /><Cyl s={[0.075, 0.03, 0.075]} at={[x, 0.135, 0.1]} c={WHITE} /></group>)}</>
    ),
    floor: (c) => (
      <><Shelves w={1.0} h={1.2} n={3} c={WHITE} />{shelfYs(3, 1.2).flatMap((y, r) => row(5, 0.85, (x, k) => <Box key={`${r}${k}`} s={[0.13, 0.18, 0.1]} at={[x, y + 0.11, 0.03]} c={(k + r) % 3 ? WHITE : (r ? c : '#3a86ff')} />))}
        <Cyl s={[0.04, 0.5, 0.04]} at={[0, 1.45, -0.1]} c="#c8ccd4" /><Box s={[0.5, 0.16, 0.06]} at={[0, 1.72, -0.1]} c="#2ecc71" glow={1} /><Box s={[0.16, 0.5, 0.06]} at={[0, 1.72, -0.1]} c="#2ecc71" glow={1} /></>
    ),
  },
  pets: {
    top: (c, i) => i ? (
      <><Cyl s={[0.24, 0.07, 0.24]} at={[0, 0.035, 0]} c={c} /><Cyl s={[0.18, 0.02, 0.18]} at={[0, 0.07, 0]} c="#7a4a2e" /><Box s={[0.18, 0.04, 0.05]} at={[0.25, 0.025, 0.08]} c={WHITE} />{[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Ball key={`${sx}${sz}`} s={[0.05, 0.05, 0.05]} at={[0.25 + sx * 0.09, 0.025, 0.08 + sz * 0.02]} c={WHITE} />))}</>
    ) : (
      <><Box s={[0.26, 0.34, 0.12]} at={[-0.08, 0.17, 0]} c={c} /><Box s={[0.18, 0.12, 0.005]} at={[-0.08, 0.2, 0.063]} c={WHITE} /><Ball s={[0.06, 0.06, 0.005]} at={[-0.08, 0.2, 0.066]} c="#7a4a2e" /><Ball s={[0.12, 0.12, 0.12]} at={[0.2, 0.06, 0.05]} c="#e5383b" /></>
    ),
    floor: (c) => (
      <><Cyl s={[0.7, 0.14, 0.7]} at={[-0.3, 0.07, 0.1]} c={c} /><Cyl s={[0.56, 0.06, 0.56]} at={[-0.3, 0.13, 0.1]} c="#efe9dd" /><Ball s={[0.26, 0.2, 0.36]} at={[-0.3, 0.24, 0.1]} c="#e8a35b" /><Ball s={[0.16, 0.15, 0.15]} at={[-0.3, 0.34, 0.3]} c="#e8a35b" />
        <Box s={[0.5, 0.06, 0.5]} at={[0.4, 0.03, 0]} c="#a87b56" /><Cyl s={[0.16, 1.0, 0.16]} at={[0.4, 0.55, 0]} c="#d9b98a" /><Box s={[0.46, 0.06, 0.4]} at={[0.4, 1.08, 0]} c="#a87b56" /><Ball s={[0.08, 0.08, 0.08]} at={[0.55, 0.9, 0.12]} c={GOLD} /><Cyl s={[0.008, 0.16, 0.008]} at={[0.55, 1.0, 0.12]} c={WHITE} /></>
    ),
  },
  studio: {
    top: (c, i) => i ? (
      <><Box s={[0.34, 0.015, 0.24]} at={[-0.08, 0.008, 0]} rotation-y={0.15} c={DARK} /><Box s={[0.28, 0.005, 0.18]} at={[-0.08, 0.018, 0]} rotation-y={0.15} c="#3a3f4a" glow={0.2} />
        <Cyl s={[0.015, 0.2, 0.015]} at={[0.02, 0.025, 0.06]} rotation-z={Math.PI / 2} rotation-y={0.6} c={WHITE} />
        {[0, 1, 2, 3, 4].map((k) => <Box key={k} s={[0.07, 0.003, 0.16]} at={[0.24, 0.01 + k * 0.004, 0.02]} rotation-y={-0.5 + k * 0.22} c={k === 2 ? c : hue(k * 2 + 1)} />)}</>
    ) : (
      <><Box s={[0.36, 0.02, 0.24]} at={[0, 0.01, 0.04]} c="#c8ccd4" /><Box s={[0.36, 0.24, 0.015]} at={[0, 0.13, -0.08]} rotation-x={-0.2} c="#c8ccd4" /><Box s={[0.32, 0.2, 0.005]} at={[0, 0.13, -0.07]} rotation-x={-0.2} c="#151a24" glow={0.4} />
        {[0, 1, 2, 3, 4].map((k) => <Box key={k} s={[0.08 + ((k * 7) % 5) * 0.03, 0.012, 0.002]} at={[-0.1 + ((k * 7) % 5) * 0.015 + (k % 2) * 0.03, 0.2 - k * 0.032, -0.064 + k * 0.006]} rotation-x={-0.2} c={['#7fe0b8', '#ffd166', '#7fb8ff', c, '#ff8fd0'][k]} glow={1} />)}
        <Cyl s={[0.09, 0.1, 0.09]} at={[0.27, 0.05, 0.06]} c={c} /><Box s={[0.02, 0.05, 0.03]} at={[0.32, 0.05, 0.06]} c={c} /></>
    ),
    floor: (c, i) => i % 2 ? (
      <>{[-1, 1].map((sx) => <Box key={sx} s={[0.05, 1.7, 0.05]} at={[sx * 0.55, 0.85, 0]} c="#c8ccd4" />)}<Box s={[1.2, 0.85, 0.04]} at={[0, 1.2, 0]} c={WHITE} /><Box s={[1.24, 0.04, 0.06]} at={[0, 0.76, 0.02]} c="#c8ccd4" />
        {[0, 1, 2, 3, 4, 5].map((k) => <Box key={k} s={[0.14, 0.14, 0.005]} at={[-0.45 + (k % 3) * 0.17, 1.42 - Math.floor(k / 3) * 0.2, 0.025]} rotation-z={(k % 2 ? 0.08 : -0.06)} c={['#ffd166', '#ff8fd0', '#7fe0b8', '#7fb8ff', '#ffd166', '#ffb703'][k]} />)}
        {[0.12, 0.24, 0.18, 0.34].map((h, k) => <Box key={`b${k}`} s={[0.08, h, 0.005]} at={[0.15 + k * 0.11, 0.95 + h / 2, 0.025]} c={k === 3 ? c : '#3a86ff'} />)}
        <Box s={[0.48, 0.008, 0.005]} at={[0.3, 0.95, 0.026]} c={DARK} /></>
    ) : (
      <><Table w={1.25} d={0.6} h={0.75} c={WHITE} />{[-0.3, 0.3].map((x, k) => <group key={x}><Box s={[0.08, 0.2, 0.08]} at={[x, 0.85, -0.12]} c={DARK} /><Box s={[0.54, 0.34, 0.03]} at={[x, 1.1, -0.12]} rotation-y={-x * 0.5} c={DARK} />
          <Box s={[0.5, 0.3, 0.005]} at={[x, 1.1, -0.103]} rotation-y={-x * 0.5} c={k ? c : '#1d6fe0'} glow={0.6} /><Box s={[0.3, 0.05, 0.004]} at={[x - 0.05, 1.17, -0.099]} rotation-y={-x * 0.5} c={WHITE} glow={0.6} /><Box s={[0.2, 0.03, 0.004]} at={[x - 0.1, 1.08, -0.099]} rotation-y={-x * 0.5} c={WHITE} glow={0.4} /></group>)}
        <Box s={[0.4, 0.02, 0.13]} at={[0, 0.76, 0.12]} c="#c8ccd4" /><Ball s={[0.05, 0.025, 0.08]} at={[0.3, 0.76, 0.13]} c="#c8ccd4" /><Pot at={[0.52, 0.75, 0.15]} s={0.6} /></>
    ),
  },
  services: {
    top: (c, i) => i ? (
      <><Box s={[0.36, 0.22, 0.12]} at={[0, 0.11, 0]} rotation-x={-0.25} c={DARK} />{row(3, 0.3, (x, k) => <Box key={k} s={[0.09, 0.14, 0.01]} at={[x, 0.17, 0.05]} rotation-x={-0.25} c={k === 1 ? c : hue(k * 3 + 2)} />)}</>
    ) : (
      <><Box s={[0.3, 0.02, 0.22]} at={[0, 0.01, 0.04]} c="#c8ccd4" /><Box s={[0.3, 0.2, 0.012]} at={[0, 0.11, -0.07]} rotation-x={-0.2} c="#c8ccd4" /><Box s={[0.27, 0.17, 0.004]} at={[0, 0.11, -0.063]} rotation-x={-0.2} c={c} glow={0.5} /><Cyl s={[0.08, 0.1, 0.08]} at={[0.25, 0.05, 0.05]} c={WHITE} /></>
    ),
    floor: (c) => (
      <><Box s={[0.84, 0.08, 0.26]} at={[0, 0.04, 0]} c="#c8ccd4" /><Box s={[0.8, 1.7, 0.03]} at={[0, 0.93, -0.02]} c={c} /><Box s={[0.8, 0.3, 0.031]} at={[0, 1.5, -0.02]} c={WHITE} /><Cyl s={[0.38, 0.02, 0.38]} at={[0, 0.95, 0.0]} rotation-x={Math.PI / 2} c={WHITE} />
        {[0, 1, 2].map((k) => <Box key={k} s={[0.6 - k * 0.12, 0.05, 0.01]} at={[0, 0.55 - k * 0.1, 0]} c={WHITE} />)}<Pot at={[0.62, 0, 0.1]} s={1.3} /></>
    ),
  },
}

/** One of the two little sets on its own, for a table on the footpath, or null without a category. Goes inside a `<Bake>`. */
export function littleGoods(category: string | undefined, c: string, i: number): ReactNode {
  const cat = categoryOf(category)
  return cat && LOOKS[cat.kit].top(c, i)
}
/**
 * Where goods go: two sets either side of the owner, more along the counter where no product photo stands, two big
 * pieces on plinths in the front corners inside, two more along the side walls where no photo hangs, and a low table
 * each side out in front. `counter` and `wall` are how many photos ProductDisplay put there, filled in its order.
 */
const TOPS = [-0.8, 0.8]
const COUNTER_SPOTS = [-2.9, -1.75, 1.75, 2.9]
const FLOORS = [-(H - 0.95), H - 0.95]
const PLINTH = 0.6
const Plinth = ({ x, z, ry, h = PLINTH, k = 1, children }: { x: number; z: number; ry: number; h?: number; k?: number; children: ReactNode }) => (
  <group position={[x, 0.12, z]} rotation-y={ry}><Box s={[1.4 * k, h, 1.0 * k]} at={[0, h / 2, 0]} c="#5a4636" /><group position={[0, h, 0]} scale={k}>{children}</group></group>
)
export function Goods({ category, c, counter = 0, wall = 0, front = true }: { category?: string; c: string; counter?: number; wall?: number; /** Off while the footpath tables of the No Vehicle Zone stand there. */ front?: boolean }) {
  const cat = categoryOf(category)
  if (!cat) return null
  const look = LOOKS[cat.kit]
  const tops = [...TOPS, ...COUNTER_SPOTS.slice(counter)]
  // Wall photos go left back, left front, right back, right front
  const sides = [wall < 1 && -1, wall < 3 && 1].filter((v): v is number => v !== false)
  return (
    <Bake k={`goods-${cat.kit}-${c}-${counter}-${wall}-${front}`}>
      {tops.map((x, i) => <group key={`t${i}`} position={[x, 1.19, H - 0.55]} rotation-y={(i % 3 - 1) * 0.2}>{look.top(c, i % 2)}</group>)}
      {/* On plinths, so they show over the counter */}
      {FLOORS.map((x, i) => <Plinth key={`f${i}`} x={x} z={0.5} ry={i ? -0.35 : 0.35}>{look.floor(c, i)}</Plinth>)}
      {sides.map((sx) => <Plinth key={`s${sx}`} x={sx * (H - 0.8)} z={-2.0} ry={-sx * 1.1} h={0.45} k={0.85}>{look.floor(c, sx > 0 ? 0 : 1)}</Plinth>)}
      {/* Out in front, to draw people in */}
      {front && [-1, 1].map((sx) => <group key={`o${sx}`} position={[sx * 2.5, 0.12, H + 0.55]}><Table w={0.9} d={0.5} h={0.62} c="#5a4636" /><group position={[0, 0.62, 0]} scale={1.15}>{look.top(c, sx > 0 ? 1 : 0)}</group></group>)}
    </Bake>
  )
}
