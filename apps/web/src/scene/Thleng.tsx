import { SIDE_SCREEN, THLENG_TABLE as T } from '@winter-fest/shared'
import { useMemo } from 'react'
import { useStore } from '../lib/store.ts'
import { Label } from './Players.tsx'
import { Bake, Ball, Box, Cyl, FONT, Many, type Placed, makeCanvas } from './prims.tsx'

/** The back row stands on a step, so its plates show over the ones in front. */
const STEP = { h: 0.34, d: 0.62 }
const ROWS = [{ z: T.z1 - 0.32, y: T.h }, { z: T.z1 - 0.85, y: T.h }, { z: T.z0 + 0.32, y: T.h + STEP.h }]
const COLS = 19
const GAP = 0.56
/** Where plates go on one table, from the middle outward. The very first place is kept for your own. */
const SPOTS = ROWS.flatMap((r) => Array.from({ length: COLS }, (_, i) => ({ x: (i - (COLS - 1) / 2) * GAP, y: r.y, z: r.z })))
  .sort((a, b) => Math.hypot(a.x, (T.z1 - a.z) * 3) - Math.hypot(b.x, (T.z1 - b.z) * 3))
const [MINE, ...OTHERS] = SPOTS
const WRAPS = ['#c8321e', '#2fb58a', '#3f6fd8', '#a46bff', '#e08a2c']
const GOLD = '#f2c94c'
const BRASS = '#c9973f'

/** Dawhthlak Zan: a table of plates and a banner under each side screen, on 24 and 25 December. */
export function Thleng() {
  const on = useStore((s) => s.thleng.phase !== null)
  return on ? <><Banners /><Tables /><Plates /></> : null
}

/** A little outward, so the feet of the stage arch do not cover the first letters from the middle of the pit. */
function Banners() {
  const tex = useMemo(() => {
    const { g, tex } = makeCanvas(1280, 268)
    g.fillStyle = '#8a1c2b'
    g.fillRect(0, 0, 1280, 268)
    g.strokeStyle = GOLD
    g.lineWidth = 8
    g.strokeRect(16, 16, 1248, 236)
    g.fillStyle = '#fff6dc'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 128px ${FONT}`
    g.fillText('Dawhthlak Thleng', 640, 140, 1160)
    return tex
  }, [])
  return [-1, 1].map((s) => (
    <group key={s} position={[s * (SIDE_SCREEN.x + 0.9), 5, SIDE_SCREEN.z]} rotation-y={-s * SIDE_SCREEN.tilt}>
      <mesh position-z={-0.06}><boxGeometry args={[10.2, 2.24, 0.1]} /><meshLambertMaterial color="#2a1216" /></mesh>
      <mesh><planeGeometry args={[10, 2.1]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    </group>
  ))
}

function Tables() {
  const mid = (T.z0 + T.z1) / 2
  const d = T.z1 - T.z0
  return (
    <Bake>
      {[-1, 1].map((s) => (
        <group key={s} position-x={s * SIDE_SCREEN.x}>
          <Box s={[T.w, T.h, d]} at={[0, T.h / 2, mid]} c="#9c2230" />
          <Box s={[T.w + 0.06, 0.05, d + 0.06]} at={[0, T.h - 0.02, mid]} c="#f4ecdc" />
          <Box s={[T.w + 0.02, 0.1, 0.02]} at={[0, T.h - 0.2, T.z1 + 0.01]} c={GOLD} glow={0.3} />
          <Box s={[T.w, STEP.h, STEP.d]} at={[0, T.h + STEP.h / 2, T.z0 + STEP.d / 2]} c="#9c2230" />
          <Box s={[T.w + 0.04, 0.03, STEP.d + 0.04]} at={[0, T.h + STEP.h - 0.01, T.z0 + STEP.d / 2]} c="#f4ecdc" />
        </group>
      ))}
    </Bake>
  )
}

function Plates() {
  const { phase, left } = useStore((s) => s.thleng)
  const mine = useStore((s) => s.myThleng)
  const own = mine && !mine.gift ? mine.side : null
  const [l, r] = left
  const { rims, plates, boxes, bows } = useMemo(() => {
    const rims: Placed[] = []
    const plates: Placed[] = []
    const boxes: Placed[] = []
    const bows: Placed[] = []
    ;[l, r].forEach((n, side) => OTHERS.slice(0, n - (own === side ? 1 : 0)).forEach((p, i) => {
      const x = p.x + (side ? 1 : -1) * SIDE_SCREEN.x
      rims.push({ at: [x, p.y + 0.02, p.z], s: [0.48, 0.03, 0.48] })
      plates.push({ at: [x, p.y + 0.028, p.z], s: [0.4, 0.03, 0.4] })
      const ry = (i * 1.7) % 0.9 - 0.45
      boxes.push({ at: [x, p.y + 0.15, p.z], s: [0.24, 0.2, 0.24], ry, c: WRAPS[(i * 3 + side) % WRAPS.length] })
      bows.push({ at: [x, p.y + 0.152, p.z], s: [0.05, 0.21, 0.25], ry }, { at: [x, p.y + 0.152, p.z], s: [0.25, 0.21, 0.05], ry })
    }))
    return { rims, plates, boxes, bows }
  }, [l, r, own])
  return (
    <>
      {rims.length > 0 && <><Many kind="cyl" items={rims} c={BRASS} /><Many kind="cyl" items={plates} c="#e9c877" /></>}
      {phase === 'open' && rims.length > 0 && <><Many kind="box" items={boxes} c="#c8321e" /><Many kind="box" items={bows} c={GOLD} /></>}
      {own !== null && (
        <group position={[(own ? 1 : -1) * SIDE_SCREEN.x + MINE.x, MINE.y, MINE.z]}>
          <Bake key={phase}>
            <Cyl s={[0.6, 0.02, 0.6]} at={[0, 0.012, 0]} c={GOLD} glow={1} />
            <Cyl s={[0.52, 0.03, 0.52]} at={[0, 0.025, 0]} c={BRASS} />
            <Cyl s={[0.43, 0.03, 0.43]} at={[0, 0.034, 0]} c="#e9c877" />
            {phase === 'open' && <>
              <Box s={[0.28, 0.24, 0.28]} at={[0, 0.17, 0]} c="#c8321e" glow={0.25} />
              <Box s={[0.06, 0.25, 0.29]} at={[0, 0.172, 0]} c={GOLD} /><Box s={[0.29, 0.25, 0.06]} at={[0, 0.172, 0]} c={GOLD} />
              {[-1, 1].map((k) => <Ball key={k} s={[0.12, 0.08, 0.07]} at={[k * 0.06, 0.33, 0]} c={GOLD} />)}
            </>}
          </Bake>
          <Label text="Your plate" y={0.75} />
        </group>
      )}
    </>
  )
}
