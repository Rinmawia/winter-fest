import { littleGoods } from './goods.tsx'
import { useFrame } from '@react-three/fiber'
import { Anim, KAWNCHEI_GATES, OTB_SKINS, type Product, RN, RN_LANES, RN_LAP, RN_RISE, hill, lapsTo, STALL_HALF, type StallInfo, inArena, rupees } from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { streetHidden } from './Areas.tsx'
import { reach } from '../lib/farSight.ts'
import { GFX } from '../lib/gfx.ts'
import { otbStreet, streetOtb } from '../lib/otb.ts'
import { detail, me, newPose, serverNow } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { GAIT, OTB_SPACE, gather, stroll, strollers } from '../lib/strollers.ts'
import { Avatar } from './Avatar.tsx'
import { loadLogo, shade } from './BizScene.tsx'
import { Field } from './Crowd.tsx'
import { Label } from './Players.tsx'
import { OTB_SPOTS } from './otbSpots.ts'
import { Bake, Ball, Box, Cyl, fitText, makeCanvas } from './prims.tsx'

/** Ramhlun North as a No Vehicle Zone: the crowd on foot, OTB dancing in the street, the signs at both entrances, and the goods on the footpath. The Admin turns it on. */

// ---- The crowd ----

/** From the fest the street is only seen from this near, and in it the haze hides everything further than this. */
const NEAR = 34
const FAR = 92
/** How near somebody must be for a full body, and how much further they may go before they lose it again. */
const FULL = 15
const KEEP = 20

function Close({ i, at }: { i: number; at: Map<number, THREE.Group> }) {
  const s = strollers[i]
  const pose = useMemo(() => { const p = newPose(s.anim); p.hold = s.hold; return p }, [s])
  useFrame(() => { pose.anim = s.anim })
  return (
    <group ref={(g) => { if (g) { g.visible = false; at.set(i, g) } else at.delete(i) }} scale={s.size}>
      <Avatar look={s.look} pose={pose} hold={s.hold} phone={s.phone} pace={GAIT} beam={false} />
    </group>
  )
}
export function Strollers() {
  const quality = useStore((s) => s.quality)
  const [most, bodies] = GFX[quality].walkers
  const field = useMemo(() => {
    gather(most)
    const f = new Field()
    for (let i = 0; i < most; i++) f.dress(i, strollers[i])
    return f
  }, [most])
  useEffect(() => () => { field.body.geometry.dispose(); field.shadow.geometry.dispose() }, [field])
  const [close, setClose] = useState<number[]>([])
  const at = useRef(new Map<number, THREE.Group>()).current
  const look = useRef(0)
  useFrame(({ camera, clock }, dt) => {
    const eye = camera.position
    const on = !streetHidden(eye) && eye.z < RN.z1 + reach(NEAR)
    field.body.visible = field.shadow.visible = on
    if (!on) { if (close.length) setClose([]); return }
    stroll(most, serverNow(), dt, eye.x)
    const who = field.who.array as Float32Array
    const act = field.act.array as Float32Array
    const far: [number, number][] = []
    for (let i = 0; i < most; i++) {
      const s = strollers[i]
      const d = Math.hypot(s.x - eye.x, s.z - eye.z)
      const seen = d > 1.6 && d < reach(FAR)
      const g = at.get(i)
      if (g) { g.visible = seen; g.position.set(s.x, s.y, s.z); g.rotation.y = s.ry }
      act[i * 4 + 3] = seen && !g ? s.size : 0
      if (d < KEEP) far.push([i, d])
      who[i * 4] = s.x; who[i * 4 + 1] = s.y; who[i * 4 + 2] = s.z; who[i * 4 + 3] = s.ry
      act[i * 4] = s.anim
      // The graphics card adds the time itself, so taking some of it away makes a stroll out of a run
      act[i * 4 + 1] = ((i * 0.618) % 10) - clock.elapsedTime * (1 - GAIT)
    }
    field.top = most
    for (const m of [field.body, field.shadow]) (m.geometry as THREE.InstancedBufferGeometry).instanceCount = most
    field.who.needsUpdate = field.act.needsUpdate = true
    look.current += dt
    if (look.current < 0.35) return
    look.current = 0
    // One more full body at a time, so nobody feels it
    const was = new Set(close)
    const want = far.sort((a, b) => a[1] - b[1]).filter(([i, d]) => d < FULL || was.has(i)).slice(0, Math.round(bodies * detail.share))
    let fresh = 1
    const next = want.map(([i]) => i).filter((i) => was.has(i) || fresh-- > 0)
    if (next.length !== close.length || next.some((i) => !was.has(i))) setClose(next)
  }, -2)
  return (
    <>
      <primitive object={field.body} dispose={null} />
      <primitive object={field.shadow} dispose={null} />
      {close.filter((i) => i < most).map((i) => <Close key={i} i={i} at={at} />)}
    </>
  )
}

// ---- OTB in the street ----

/** From further off nobody can tell who dances there. */
const OTB_FAR = 70
export function StreetOtb() {
  const root = useRef<THREE.Group>(null!)
  const poses = useMemo(() => OTB_SKINS.map(() => newPose(Anim.otb)), [])
  const sign = useMemo(() => {
    const c = makeCanvas(512, 128)
    c.g.fillStyle = '#14101f'
    c.g.fillRect(0, 0, 512, 128)
    c.g.fillStyle = '#ffd166'
    fitText(c.g, 'OTB in the kawnchei', 256, 66, 480, 90, 70)
    c.tex.needsUpdate = true
    return c.tex
  }, [])
  useEffect(() => () => { sign.dispose(); streetOtb.since = 0 }, [sign])
  useFrame(({ camera }) => {
    const { x, z } = OTB_SPACE
    const eye = camera.position
    const put = (o: THREE.Vector3, to: number) => { const laps = lapsTo(x, to); o.set(x + laps * RN_LAP, hill(x) - laps * RN_RISE, z) }
    const g = root.current
    put(g.position, eye.x)
    g.visible = !streetHidden(eye) && Math.hypot(g.position.x - eye.x, z - eye.z) < reach(OTB_FAR)
    const now = serverNow()
    const { start, live } = otbStreet(now)
    poses.forEach((p, i) => {
      p.danceAt = start
      // Between the dances they catch their breath, and one after the other waves
      p.anim = live ? Anim.otb : Math.floor((now - start) / 2200) % poses.length === i ? Anim.wave : Anim.idle
    })
    put(streetOtb.pos, me.pos.x)
    streetOtb.since = live && !inArena(me.pos.z) ? start : 0
  }, -4)
  const { w, d } = OTB_SPACE
  return (
    <group ref={root}>
      <Bake>
        <Box s={[w, 0.04, d]} at={[0, 0.03, 0]} c="#7a1626" />
        {[-1, 1].map((k) => <Box key={k} s={[w, 0.05, 0.08]} at={[0, 0.045, (k * d) / 2]} c="#ffcf6b" glow={1} />)}
        {[-1, 1].map((k) => <Box key={`s${k}`} s={[0.08, 0.05, d]} at={[(k * w) / 2, 0.045, 0]} c="#ffcf6b" glow={1} />)}
        {/* Two small speakers at the back, and a low rope round the sides and the back */}
        {[-1, 1].map((k) => <group key={`b${k}`}><Box s={[0.6, 1.1, 0.5]} at={[k * (w / 2 - 0.5), 0.55, d / 2 - 0.4]} c="#10161f" /><Cyl s={[0.4, 0.04, 0.4]} at={[k * (w / 2 - 0.5), 0.38, d / 2 - 0.66]} rotation-x={Math.PI / 2} c="#3a4252" /><Cyl s={[0.24, 0.04, 0.24]} at={[k * (w / 2 - 0.5), 0.82, d / 2 - 0.66]} rotation-x={Math.PI / 2} c="#3a4252" /></group>)}
        {[-1, 1].flatMap((k) => [-1, 1].map((f) => <group key={`${k}${f}`}><Cyl s={[0.07, 0.95, 0.07]} at={[(k * w) / 2, 0.48, (f * d) / 2]} c="#e0b24a" /><Ball s={[0.13, 0.13, 0.13]} at={[(k * w) / 2, 0.98, (f * d) / 2]} c="#ffd98a" /></group>))}
        {[-1, 1].map((k) => <Box key={`r${k}`} s={[0.05, 0.05, d]} at={[(k * w) / 2, 0.82, 0]} c="#a3202b" />)}
        <Box s={[w, 0.05, 0.05]} at={[0, 0.82, d / 2]} c="#a3202b" />
        <Box s={[2.7, 0.76, 0.06]} at={[0, 1.02, d / 2 + 0.02]} c="#c9d0d6" />
      </Bake>
      <mesh position={[0, 1.02, d / 2 - 0.02]} rotation-y={Math.PI}><planeGeometry args={[2.56, 0.64]} /><meshBasicMaterial map={sign} /></mesh>
      {/* They face the other side of the street */}
      <group rotation-y={Math.PI}>
        {OTB_SKINS.map((m, i) => (
          <group key={m.name} position={[OTB_SPOTS[i].x, 0.05, OTB_SPOTS[i].z - 2.7]}>
            <Avatar look={m.look} pose={poses[i]} hold={null} />
            <Label person text={m.name} y={2.35} />
          </group>
        ))}
      </group>
    </group>
  )
}

// ---- The signs ----

const SIGN = { w: 512, h: 768 }
/** The round sign with a red ring, and under it what it means. */
function drawSign(g: CanvasRenderingContext2D) {
  const { w, h } = SIGN
  g.fillStyle = '#f6f8fa'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = '#c81e2b'
  g.lineWidth = 12
  g.strokeRect(12, 12, w - 24, h - 24)
  const cy = 232
  g.fillStyle = '#ffffff'
  g.beginPath(); g.arc(256, cy, 176, 0, Math.PI * 2); g.fill()
  g.lineWidth = 40
  g.beginPath(); g.arc(256, cy, 170, 0, Math.PI * 2); g.stroke()
  // A car over a scooter
  g.fillStyle = g.strokeStyle = '#14181d'
  g.beginPath(); g.moveTo(160, 206); g.lineTo(184, 200); g.lineTo(208, 160); g.lineTo(300, 160); g.lineTo(328, 200); g.lineTo(352, 208); g.lineTo(352, 232); g.lineTo(160, 232); g.closePath(); g.fill()
  for (const x of [200, 312]) { g.beginPath(); g.arc(x, 234, 17, 0, Math.PI * 2); g.fill() }
  g.fillStyle = '#ffffff'
  g.beginPath(); g.moveTo(214, 170); g.lineTo(250, 170); g.lineTo(250, 198); g.lineTo(200, 198); g.closePath(); g.fill()
  g.beginPath(); g.moveTo(260, 170); g.lineTo(295, 170); g.lineTo(313, 198); g.lineTo(260, 198); g.closePath(); g.fill()
  g.lineWidth = 11
  g.lineCap = g.lineJoin = 'round'
  for (const x of [212, 300]) { g.beginPath(); g.arc(x, 330, 18, 0, Math.PI * 2); g.stroke() }
  g.beginPath(); g.moveTo(212, 330); g.lineTo(222, 296); g.lineTo(204, 296); g.moveTo(222, 300); g.lineTo(238, 324); g.lineTo(268, 324); g.lineTo(290, 302); g.lineTo(280, 272); g.lineTo(264, 272); g.stroke()
  g.strokeStyle = '#c81e2b'
  g.lineWidth = 26
  g.beginPath(); g.moveTo(140, cy - 116); g.lineTo(372, cy + 116); g.stroke()
  g.fillStyle = '#c81e2b'
  fitText(g, 'NO VEHICLE', 256, 474, 450, 92, 84)
  fitText(g, 'ZONE', 256, 554, 450, 92, 84)
  g.fillStyle = '#14181d'
  fitText(g, 'Please walk in', 256, 632, 440, 50, 44)
  fitText(g, 'Delivery & taxi: meet here', 256, 696, 440, 46, 40, 600)
}
/** One at each entrance, beside the lane, turned a little towards them. */
const SIGNS = [{ x: RN_LANES[0].x1 + 0.75, z: RN.z1 + 0.75, ry: -0.35 }, { x: RN_LANES[1].x0 - 0.8, z: RN.z1 + 0.75, ry: 0.35 }]
export function ZoneSigns() {
  const cv = useMemo(() => { const c = makeCanvas(SIGN.w, SIGN.h); drawSign(c.g); c.tex.needsUpdate = true; return c }, [])
  useEffect(() => () => cv.tex.dispose(), [cv])
  return (
    <>
      {SIGNS.map((s) => (
        <group key={s.x} position={[s.x, 0, s.z]} rotation-y={s.ry}>
          <Bake><Cyl s={[0.09, 2.6, 0.09]} at={[0, 1.3, -0.05]} c="#8b939c" /><Cyl s={[0.5, 0.08, 0.5]} at={[0, 0.04, -0.05]} c="#3a3f4a" /><Box s={[1.06, 1.56, 0.05]} at={[0, 1.95, 0]} c="#c9d0d6" /></Bake>
          <mesh position={[0, 1.95, 0.03]}><planeGeometry args={[1, 1.5]} /><meshBasicMaterial map={cv.tex} /></mesh>
        </group>
      ))}
      {/* Where food changes hands and rides begin and end */}
      {KAWNCHEI_GATES.map((g) => (
        <mesh key={g.x} position={[g.x, 0.06, g.z]} rotation-x={-Math.PI / 2} raycast={() => null}><ringGeometry args={[1.15, 1.35, 40]} /><meshBasicMaterial color="#ffc400" transparent opacity={0.55} depthWrite={false} /></mesh>
      ))}
    </>
  )
}

// ---- Before the stores ----

const CARD = { w: 256, h: 320, cols: 4, rows: 2 }
const MOST = CARD.cols * CARD.rows
/** The middle of each table, and how high its top is. The owner stands between them. */
const TABLES = [-2.35, 2.35]
const TOP = 0.78
const DEEP = STALL_HALF + 0.62
/** Where the owner stands, in the store's own frame. */
export const OUTSIDE: [number, number, number] = [0, 0.02, STALL_HALF + 0.75]
/** Four cards on each table, two big ones behind and two smaller ones in front. */
const cardAt = (i: number) => {
  const front = i % 4 > 1
  return { x: TABLES[Math.floor(i / 4)] + (i % 2 ? 0.62 : -0.62) * (front ? 0.8 : 1), y: TOP + (front ? 0.02 : 0.3), z: DEEP + (front ? 0.24 : -0.2), w: front ? 0.6 : 0.86 }
}
function drawCard(g: CanvasRenderingContext2D, p: Product, x: number, y: number, color: string, img: HTMLImageElement | null) {
  const { w, h } = CARD
  g.fillStyle = '#fffaf0'
  g.fillRect(x, y, w, h)
  g.fillStyle = shade(color, 0.7)
  g.fillRect(x + 10, y + 10, w - 20, w - 20)
  if (img) {
    const side = Math.min(img.width, img.height)
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, x + 10, y + 10, w - 20, w - 20)
  } else { g.fillStyle = '#ffffff'; fitText(g, p.name, x + w / 2, y + w / 2, w - 44, 60, 44) }
  g.fillStyle = '#14181d'
  if (p.paise === null) fitText(g, p.name, x + w / 2, y + 284, w - 24, 40, 32)
  else { if (img) fitText(g, p.name, x + w / 2, y + 268, w - 24, 30, 24, 600); g.fillStyle = '#b3261e'; fitText(g, rupees(p.paise), x + w / 2, y + 298, w - 24, 34, 30) }
}
/** A store's products on two tables on the footpath: the pictures share one sheet, so a store costs two draws. */
export function Footpath({ s }: { s: StallInfo }) {
  const items = useMemo(() => (s.test ? [] : [...s.products].sort((a, b) => Number(!!b.img) - Number(!!a.img)).slice(0, MOST)), [s])
  // One table each for a few of them
  const spots = useMemo(() => items.map((_, i) => (items.length <= 4 ? [0, 4, 1, 5][i] : i)), [items])
  const cv = useMemo(() => (items.length ? makeCanvas(CARD.w * CARD.cols, CARD.h * CARD.rows) : null), [items])
  useEffect(() => {
    if (!cv) return
    let live = true
    items.forEach((p, i) => {
      const draw = (img: HTMLImageElement | null) => { drawCard(cv.g, p, (i % CARD.cols) * CARD.w, Math.floor(i / CARD.cols) * CARD.h, s.color, img); cv.tex.needsUpdate = true }
      draw(null)
      if (p.img) void loadLogo(p.img).then((img) => { if (live && img) draw(img) })
    })
    return () => { live = false; cv.tex.dispose() }
  }, [cv, items, s.color])
  const cards = useMemo(() => {
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    spots.forEach((k, i) => {
      const c = cardAt(k)
      const h = (c.w * CARD.h) / CARD.w
      const lean = h * 0.2
      const at = pos.length / 3
      pos.push(c.x - c.w / 2, c.y, c.z, c.x + c.w / 2, c.y, c.z, c.x + c.w / 2, c.y + h, c.z - lean, c.x - c.w / 2, c.y + h, c.z - lean)
      const u = (i % CARD.cols) / CARD.cols
      const v = 1 - Math.floor(i / CARD.cols) / CARD.rows
      uv.push(u, v - 1 / CARD.rows, u + 1 / CARD.cols, v - 1 / CARD.rows, u + 1 / CARD.cols, v, u, v)
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    return g
  }, [spots])
  useEffect(() => () => cards.dispose(), [cards])
  const taken = new Set(spots)
  return (
    <>
      <Bake k={`${s.color}:${s.category}:${spots.join()}`}>
        {TABLES.map((x, t) => (
          <group key={x} position={[x, 0, DEEP]}>
            <Box s={[2.5, TOP, 0.86]} at={[0, TOP / 2, 0]} c={shade(s.color, 0.8)} />
            <Box s={[2.6, 0.05, 0.94]} at={[0, TOP, 0]} c="#fff6e4" />
            <Box s={[2.52, 0.1, 0.88]} at={[0, 0.16, 0]} c="#f2c14e" />
            {[0, 1].map((i) => taken.has(t * 4 + i) && <Box key={i} s={[0.8, 0.3, 0.24]} at={[cardAt(t * 4 + i).x - x, TOP + 0.15, -0.26]} c="#7d5c45" />)}
            {/* The goods of their category, behind or before the products, and wrapped presents without a category */}
            {[0, 1].map((i) => { const back = !taken.has(t * 4 + i); const goods = (back || !taken.has(t * 4 + i + 2)) && littleGoods(s.category, s.color, i); return goods && <group key={`c${i}`} position={[i ? 0.6 : -0.6, TOP + 0.03, back ? -0.1 : 0.22]} scale={back ? 1.25 : 0.8}>{goods}</group> })}
            {[0, 1].map((i) => !s.category && !taken.has(t * 4 + i) && <group key={`g${i}`} position={[i ? 0.6 : -0.6, TOP + 0.03, -0.16]}><Box s={[0.46, 0.36, 0.4]} at={[0, 0.18, 0]} c={i ? '#c83313' : '#2f8f5f'} /><Box s={[0.1, 0.38, 0.42]} at={[0, 0.18, 0]} c="#ffe9a8" /><Ball s={[0.16, 0.1, 0.16]} at={[0, 0.4, 0]} c="#ffe9a8" /></group>)}
            <Ball s={[0.13, 0.17, 0.13]} at={[1.12, TOP + 0.12, 0.28]} c="#ffcf6b" glow={1} />
            <Ball s={[0.13, 0.17, 0.13]} at={[-1.12, TOP + 0.12, 0.28]} c="#ffcf6b" glow={1} />
          </group>
        ))}
      </Bake>
      {cv && <mesh geometry={cards}><meshBasicMaterial map={cv.tex} side={THREE.DoubleSide} forceSinglePass toneMapped={false} /></mesh>}
    </>
  )
}
