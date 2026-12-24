import { Goods } from './goods.tsx'
import { useFrame } from '@react-three/fiber'
import { type DecorId, DONATION_BOOTH, type Donation, type FestStats, SOCIAL_REWARD, type SocialKind, SOCIAL_SPOTS, STALLS, STALL_HALF, STATS_BOARD, STATS_KIOSK, TREE_STATS, type StallInfo, TENT_LIFT, donateLink, stallFee } from '@winter-fest/shared'
import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useBiz } from '../lib/biz.ts'
import { useStore } from '../lib/store.ts'
import { Bake, Ball, Box, Cone, Cyl, FONT, fitText, makeCanvas } from './prims.tsx'

type V3 = [number, number, number]
const H = STALL_HALF
const L = TENT_LIFT
const BULBS = ['#ffd166', '#ff6b5d', '#7fe0b8', '#7fb8ff', '#ff8fd0']

/** Pictures from Supabase storage, loaded once and shared by the banner, the screens and the drones. */
const logos = new Map<string, Promise<HTMLImageElement | null>>()
export function loadLogo(url: string): Promise<HTMLImageElement | null> {
  let p = logos.get(url)
  if (!p) {
    p = new Promise((done) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => done(img)
      img.onerror = () => done(null)
      img.src = url
    })
    logos.set(url, p)
  }
  return p
}
/** Draws a logo into a square, without stretching it. */
export function drawLogo(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, side: number) {
  const k = Math.min(side / img.width, side / img.height)
  const w = img.width * k
  const h = img.height * k
  g.fillStyle = '#ffffff'
  g.fillRect(x, y, side, side)
  g.drawImage(img, x + (side - w) / 2, y + (side - h) / 2, w, h)
}
export const shade = (hex: string, k: number) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`

/** The banner over the front of a tent: logo and name for a business, or the stall number when it is free. */
function Banner({ s, n }: { s: StallInfo | null; n: number }) {
  const cv = useMemo(() => makeCanvas(1024, 284), [])
  useEffect(() => {
    let live = true
    const g = cv.g
    const paint = (logo: HTMLImageElement | null) => {
      if (!live) return
      const bg = s ? shade(s.color, 0.55) : '#0f372e'
      g.fillStyle = bg
      g.fillRect(0, 0, 1024, 284)
      g.strokeStyle = s ? '#ffffffcc' : '#fff6bd'
      g.lineWidth = 8
      g.strokeRect(10, 10, 1004, 264)
      let x = 512
      let w = 940
      if (logo) {
        drawLogo(g, logo, 30, 30, 224)
        x = 254 + (1024 - 254) / 2
        w = 1024 - 254 - 50
      }
      g.fillStyle = '#ffffff'
      if (s) {
        fitText(g, s.name, x, s.tagline ? 112 : 142, w, s.tagline ? 150 : 220, 150)
        if (s.tagline) { g.fillStyle = '#fff6bd'; fitText(g, s.tagline, x, 222, w, 56, 50, 600) }
      } else {
        g.fillStyle = '#fff6bd'
        fitText(g, `Stall ${n + 1} is free`, x, 112, w, 130, 120)
        g.fillStyle = '#ffffff'
        fitText(g, `${stallFee(n + 1).toLocaleString('en-IN')} coins. Walk up to rent it`, x, 222, w, 56, 46, 600)
      }
      cv.tex.needsUpdate = true
    }
    paint(null)
    if (s?.logo) void loadLogo(s.logo).then(paint)
    return () => { live = false }
  }, [cv, s, n])
  useEffect(() => () => cv.tex.dispose(), [cv])
  return (
    <group position={[0, 4.35 + L, H + 0.34]}>
      <mesh scale={[5.6, 1.55, 1]}><planeGeometry /><meshBasicMaterial map={cv.tex} toneMapped={false} /></mesh>
      <mesh position={[0, 0, -0.04]} scale={[5.75, 1.7, 0.05]}><boxGeometry /><meshLambertMaterial color="#2a2f38" /></mesh>
    </group>
  )
}

/** Bought decorations, in the tent's own frame: +z is the front. A `store` has walls at its sides, so nothing goes round them. */
export function Decor({ items, c, store = false, out = false }: { items: DecorId[]; c: string; store?: boolean; /** The store's goods stand on the footpath, so the snowman makes room. */ out?: boolean }) {
  const snow: [number, number] = store ? (out ? [H - 0.3, H + 1.75] : [H - 0.7, H + 0.75]) : [H + 0.9, H - 1]
  const has = (d: DecorId) => items.includes(d)
  const ring: V3[] = []
  for (let k = 0; k <= 12; k++) { const t = -H + (k / 12) * 2 * H; ring.push([t, 3.12 + L, H + 0.26]); if (!store) ring.push([t, 3.12 + L, -H - 0.26], [H + 0.26, 3.12 + L, t], [-H - 0.26, 3.12 + L, t]) }
  return (
    <Bake k={items.join(',') + c + store + out}>
      {has('lights') && ring.map((p, i) => <Ball key={`l${i}`} s={[0.16, 0.16, 0.16]} at={p} c={BULBS[i % BULBS.length]} glow={1} />)}
      {has('bunting') && Array.from({ length: 11 }, (_, i) => { const t = (i + 0.5) / 11; return <Cone key={`b${i}`} s={[0.42, 0.5, 0.05]} at={[-H + t * 2 * H, 2.72 + L - Math.sin(t * Math.PI) * 0.35, H + 0.3]} rotation-z={Math.PI} c={i % 2 ? '#ffffff' : c} glow={0.15} /> })}
      {has('lanterns') && [-2.5, 0, 2.5].map((x) => <group key={`n${x}`}><Cyl s={[0.03, 0.5, 0.03]} at={[x, 2.75 + L, H + 0.3]} c="#3a2a1e" /><Ball s={[0.5, 0.62, 0.5]} at={[x, 2.25 + L, H + 0.3]} c={x ? '#ff5a3c' : '#ffb84d'} glow={0.9} /><Cyl s={[0.32, 0.06, 0.32]} at={[x, 2.55 + L, H + 0.3]} c="#3a2a1e" /></group>)}
      {has('plants') && [-1, 1].map((sx) => <group key={`p${sx}`}><Cyl s={[0.6, 0.55, 0.6]} at={[sx * (H + 0.55), 0.28, H + 0.55]} c="#8a4b2e" /><Cone s={[1, 1.5, 1]} at={[sx * (H + 0.55), 1.25, H + 0.55]} c="#2f7a4f" /><Cone s={[0.75, 1.1, 0.75]} at={[sx * (H + 0.55), 1.9, H + 0.55]} c="#3b9460" /><Ball s={[0.14, 0.14, 0.14]} at={[sx * (H + 0.55), 2.5, H + 0.55]} c="#ffd166" glow={1} /></group>)}
      {has('snowman') && <group><Ball s={[0.9, 0.85, 0.9]} at={[snow[0], 0.42, snow[1]]} c="#f4f8ff" /><Ball s={[0.64, 0.62, 0.64]} at={[snow[0], 1.08, snow[1]]} c="#f4f8ff" /><Ball s={[0.44, 0.44, 0.44]} at={[snow[0], 1.56, snow[1]]} c="#f4f8ff" /><Cone s={[0.07, 0.24, 0.07]} at={[snow[0], 1.56, snow[1] + 0.28]} rotation-x={Math.PI / 2} c="#ff7a2a" /><Cyl s={[0.36, 0.3, 0.36]} at={[snow[0], 1.86, snow[1]]} c="#1d2230" /><Box s={[0.5, 0.1, 0.5]} at={[snow[0], 1.27, snow[1]]} c={c} /></group>}
      {has('balloons') && [[0, 4.4 + L, 0], [0.35, 4.1 + L, 0.2], [-0.3, 4.15 + L, 0.25], [0.15, 4.65 + L, -0.2], [-0.2, 4.55 + L, -0.25]].map(([x, y, z], i) => <group key={`a${i}`}><Ball s={[0.5, 0.6, 0.5]} at={[-H - 0.3 + x, y, H + 0.3 + z]} c={BULBS[(i + 1) % BULBS.length]} glow={0.25} /><Cyl s={[0.015, y - 3.1 - L, 0.015]} at={[-H - 0.3 + x / 2, (y + 3.1 + L) / 2 - 0.2, H + 0.3 + z / 2]} c="#eeeeee" /></group>)}
      {has('neon') && <group>{([[0, 5.18 + L, 5.9, 0.09], [0, 3.52 + L, 5.9, 0.09], [-2.93, 4.35 + L, 0.09, 1.75], [2.93, 4.35 + L, 0.09, 1.75]] as const).map(([x, y, w, h], i) => <Box key={`e${i}`} s={[w, h, 0.08]} at={[x, y, H + 0.4]} c={c} glow={1} />)}</group>}
    </Bake>
  )
}

/** Banners on every tent, and what their owners bought for them. */
export function StallDressing() {
  const booked = useStore((s) => s.stalls)
  const decor = useBiz((s) => s.decor)
  return (
    <group>
      {STALLS.map((p, n) => {
        const s = booked.find((b) => b.n === n) ?? null
        const mine = s && !s.test ? decor[n] ?? [] : []
        return (
          <group key={n} position={[p.x, 0, p.z]} rotation-y={p.ry}>
            <Banner s={s} n={n} />
            {mine.length > 0 && <Decor items={mine} c={s?.color ?? '#ffd166'} />}
          </group>
        )
      })}
    </group>
  )
}

/** A canvas on a plane that is drawn again whenever `key` changes. */
function useBoard(w: number, h: number, key: string, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = useMemo(() => makeCanvas(w, h), [w, h])
  const paint = useRef(draw)
  paint.current = draw
  useEffect(() => {
    paint.current(cv.g)
    cv.tex.needsUpdate = true
  }, [cv, key])
  useEffect(() => () => cv.tex.dispose(), [cv])
  return cv.tex
}

const SOCIAL_LOOK = {
  discord: { bg: '#5865f2', title: 'Join our Discord', sub: 'Chat with the crowd' },
  share: { bg: '#c83313', title: 'Share Winter Fest', sub: 'Bring your friends' },
  instagram: { bg: '#d62976', title: 'Follow tlangmi', sub: '@tlangmi.co on Instagram' },
}
/** A glowing blurple frame that breathes, so the Discord banner stands out from across the corner. */
function DiscordGlow() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7f8bff', toneMapped: false }), [])
  useFrame(({ clock }) => { mat.color.setHSL(0.65, 1, 0.62 + Math.sin(clock.elapsedTime * 3) * 0.14) })
  useEffect(() => () => mat.dispose(), [mat])
  const bar = (s: [number, number, number], at: [number, number, number]) => <mesh position={at} scale={s} material={mat}><boxGeometry /></mesh>
  return <>{bar([2.8, 0.1, 0.06], [0, 3.6, 0.02])}{bar([2.8, 0.1, 0.06], [0, 0.52, 0.02])}{bar([0.1, 3.18, 0.06], [-1.38, 2.06, 0.02])}{bar([0.1, 3.18, 0.06], [1.38, 2.06, 0.02])}</>
}
function SocialBanner({ id }: { id: SocialKind }) {
  const look = SOCIAL_LOOK[id]
  const tex = useBoard(512, 600, id, (g) => {
    if (id === 'instagram') {
      // Instagram's own warm gradient
      const grad = g.createLinearGradient(0, 600, 512, 0)
      for (const [t, c] of [[0, '#feda75'], [0.3, '#fa7e1e'], [0.6, '#d62976'], [1, '#4f5bd5']] as const) grad.addColorStop(t, c)
      g.fillStyle = grad
    } else g.fillStyle = look.bg
    g.fillRect(0, 0, 512, 600)
    g.fillStyle = '#ffffff'
    fitText(g, look.title, 256, 170, 440, 230, 110)
    g.fillStyle = '#ffffffcc'
    fitText(g, look.sub, 256, 330, 440, 60, 48, 600)
    g.fillStyle = '#ffd166'
    g.beginPath()
    g.roundRect(56, 420, 400, 120, 60)
    g.fill()
    g.fillStyle = '#3a2600'
    fitText(g, `+${SOCIAL_REWARD} coins`, 256, 482, 360, 90, 72)
  })
  const coin = useRef<THREE.Group>(null!)
  useFrame((_, dt) => { coin.current.rotation.y += dt * 1.4 })
  return (
    <>
      <Bake><Cyl s={[0.12, 3.4, 0.12]} at={[-1.3, 1.7, 0]} c="#3a3f4a" /><Cyl s={[0.12, 3.4, 0.12]} at={[1.3, 1.7, 0]} c="#3a3f4a" /><Box s={[2.7, 3.12, 0.08]} at={[0, 2.06, -0.06]} c="#1d2230" /></Bake>
      <mesh position={[0, 2.06, 0]} scale={[2.56, 3, 1]}><planeGeometry /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
      {id === 'discord' && <DiscordGlow />}
      <group ref={coin} position={[0, 4.05, 0]}><mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.36, 0.36, 0.08, 24]} /><meshLambertMaterial color="#f2bf2f" emissive="#a56d00" emissiveIntensity={0.6} /></mesh></group>
    </>
  )
}

function drawStats(g: CanvasRenderingContext2D, st: FestStats | null, W: number, Hh: number) {
  g.fillStyle = '#0c2420'
  g.fillRect(0, 0, W, Hh)
  g.fillStyle = '#fff6bd'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.font = `800 64px ${FONT}`
  g.fillText('Winter Fest right now', 48, 70)
  g.fillStyle = '#ff5a3c'
  g.beginPath()
  g.arc(W - 70, 70, 16, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.font = `700 34px ${FONT}`
  g.textAlign = 'right'
  g.fillText('LIVE', W - 100, 72)
  if (!st) return
  const tiles: [string, number][] = [['Here now', st.online], ['Most today', st.peak], ['Came today', st.today], ['So far', st.visitors], ['Live stalls', st.stalls], ['Super chats today', st.supersToday]]
  tiles.forEach(([k, v], i) => {
    const x = 48 + (i % 3) * ((W - 96) / 3)
    const y = 150 + Math.floor(i / 3) * 170
    g.fillStyle = '#ffffff14'
    g.fillRect(x, y, (W - 96) / 3 - 20, 150)
    g.textAlign = 'left'
    g.fillStyle = '#ffffff'
    g.font = `800 76px ${FONT}`
    g.fillText(v.toLocaleString('en-IN'), x + 24, y + 62, (W - 96) / 3 - 60)
    g.fillStyle = '#b9d6cf'
    g.font = `600 30px ${FONT}`
    g.fillText(k, x + 24, y + 120)
  })
  // The wishing tree
  const y = 500
  g.fillStyle = '#fff6bd'
  g.font = `700 38px ${FONT}`
  g.textAlign = 'left'
  g.fillText(`Wishing tree: ${st.wishes.toLocaleString('en-IN')} wishes, ${st.wishesToday.toLocaleString('en-IN')} today`, 48, y)
  const total = st.wishColors.reduce((a, [, n]) => a + n, 0) || 1
  let x = 48
  for (const [c, n] of st.wishColors) {
    const w = ((W - 96) * n) / total
    g.fillStyle = c
    g.fillRect(x, y + 34, Math.max(4, w - 4), 26)
    x += w
  }
  if (st.lastWish) {
    g.fillStyle = '#ffffffcc'
    g.font = `italic 500 30px ${FONT}`
    g.fillText(`“${st.lastWish}”`, 48, y + 98, W - 96)
  }
}
function StatsBoard() {
  const st = useBiz((s) => s.stats)
  const W = 1280
  const Hh = 720
  const tex = useBoard(W, Hh, JSON.stringify(st), (g) => drawStats(g, st, W, Hh))
  const { w, h, y } = STATS_BOARD
  // It sits on the gate's two striped posts (x ±5, 5.6 m up), with the same numbers on both faces
  const foot = y - h / 2 - 0.15
  return (
    <>
      <Bake>
        {[-5, 5].map((x) => <Box key={x} s={[0.22, foot - 5.9, 0.22]} at={[x * 0.92, (foot + 5.9) / 2, 0]} c="#3a3f4a" />)}
        <Box s={[w + 0.3, h + 0.3, 0.3]} at={[0, y, 0]} c="#10141f" />
        {[1, -1].map((f) => <Box key={f} s={[w + 0.3, 0.08, 0.08]} at={[0, y + h / 2 + 0.15, f * 0.16]} c="#c07bff" glow={1} />)}
      </Bake>
      <mesh position={[0, y, 0.16]} scale={[w, h, 1]}><planeGeometry /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
      <mesh position={[0, y, -0.16]} rotation-y={Math.PI} scale={[w, h, 1]}><planeGeometry /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    </>
  )
}

/** A small board by the wishing tree, with the tree's own numbers. */
function TreeStats() {
  const st = useBiz((s) => s.stats)
  const tex = useBoard(768, 320, JSON.stringify(st ? [st.wishes, st.wishesToday] : null), (g) => {
    g.fillStyle = '#0f372e'
    g.fillRect(0, 0, 768, 320)
    g.fillStyle = '#fff6bd'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `800 64px ${FONT}`
    g.fillText('Wishing tree', 384, 62)
    g.fillStyle = '#ffffff'
    g.font = `800 92px ${FONT}`
    g.fillText(st ? st.wishes.toLocaleString('en-IN') : '…', 384, 170)
    g.fillStyle = '#b9d6cf'
    g.font = `600 44px ${FONT}`
    g.fillText(`wishes · ${st ? st.wishesToday.toLocaleString('en-IN') : '…'} today`, 384, 260)
  })
  return (
    <>
      <Bake><Box s={[0.16, 2.2, 0.16]} at={[-1.5, 1.05, -0.06]} c="#3a3f4a" /><Box s={[0.16, 2.2, 0.16]} at={[1.5, 1.05, -0.06]} c="#3a3f4a" /><Box s={[3.4, 1.5, 0.14]} at={[0, 2.15, -0.08]} c="#10141f" /></Bake>
      <mesh position={[0, 2.15, 0]} scale={[3.2, 1.34, 1]}><planeGeometry /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    </>
  )
}

function drawDonation(g: CanvasRenderingContext2D, d: Donation) {
  g.fillStyle = '#fdf6ea'
  g.fillRect(0, 0, 512, 720)
  g.fillStyle = '#8a1c2b'
  fitText(g, d.cause, 256, 70, 460, 110, 56)
  const q = qrcode(0, 'M')
  q.addData(donateLink(d))
  q.make()
  const n = q.getModuleCount()
  const px = Math.floor(330 / (n + 4))
  const x0 = Math.round(256 - (px * n) / 2)
  g.fillStyle = '#ffffff'
  g.fillRect(x0 - px * 2, 140 - px * 2, px * (n + 4), px * (n + 4))
  g.fillStyle = '#0c211c'
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(x0 + x * px, 140 + y * px, px, px)
  const pct = Math.min(1, d.raised / Math.max(1, d.goal))
  g.fillStyle = '#e8dccb'
  g.fillRect(40, 540, 432, 34)
  g.fillStyle = '#2fb58a'
  g.fillRect(40, 540, 432 * pct, 34)
  g.fillStyle = '#1d2230'
  fitText(g, `₹${d.raised.toLocaleString('en-IN')} of ₹${d.goal.toLocaleString('en-IN')}`, 256, 616, 440, 50, 44)
  g.fillStyle = '#5a5f6a'
  fitText(g, `${d.donors.toLocaleString('en-IN')} donors. Scan to give by UPI`, 256, 676, 440, 40, 30, 600)
}
/** The booth's numbers, up on top of it where the whole photobooth can see them. */
function drawCharityTop(g: CanvasRenderingContext2D, d: Donation) {
  g.fillStyle = '#10141f'
  g.fillRect(0, 0, 768, 264)
  g.fillStyle = '#ffffff'
  fitText(g, `₹${d.raised.toLocaleString('en-IN')} raised`, 384, 66, 700, 90, 76)
  const pct = Math.min(1, d.raised / Math.max(1, d.goal))
  g.fillStyle = '#2a3142'
  g.beginPath(); g.roundRect(48, 128, 672, 34, 17); g.fill()
  g.fillStyle = '#2fb58a'
  g.beginPath(); g.roundRect(48, 128, Math.max(34, 672 * pct), 34, 17); g.fill()
  g.fillStyle = '#ffd166'
  fitText(g, `${Math.round(pct * 100)}% of ₹${d.goal.toLocaleString('en-IN')} · ${d.donors.toLocaleString('en-IN')} ${d.donors === 1 ? 'donor' : 'donors'}`, 384, 214, 700, 50, 42, 600)
}
function DonationBooth() {
  const d = useBiz((s) => s.donation)
  const tex = useBoard(512, 720, JSON.stringify(d), (g) => drawDonation(g, d))
  const top = useBoard(768, 264, JSON.stringify([d.raised, d.goal, d.donors]), (g) => drawCharityTop(g, d))
  const sign = useBoard(512, 128, 'sign', (g) => { g.fillStyle = '#8a1c2b'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#ffffff'; fitText(g, 'Support tlangmi.co', 256, 64, 470, 100, 80) })
  return (
    <>
      <Bake>
        <Box s={[1.2, 1.1, 3.2]} at={[-0.3, 0.55, 0]} c="#7d5c45" />
        <Box s={[1.35, 0.1, 3.35]} at={[-0.3, 1.13, 0]} c="#ffe9c2" />
        {[-1.5, 1.5].map((z) => <Cyl key={z} s={[0.1, 3, 0.1]} at={[-0.8, 1.5, z]} c="#ffe9c2" />)}
        <Box s={[0.12, 0.8, 3.3]} at={[-0.8, 3.1, 0]} c="#8a1c2b" />
        <Ball s={[0.3, 0.3, 0.3]} at={[0.1, 1.3, 1.1]} c="#ff5a7a" glow={0.6} />
      </Bake>
      <mesh position={[-0.72, 3.1, 0]} rotation-y={Math.PI / 2} scale={[3.2, 0.78, 1]}><planeGeometry /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
      <mesh position={[0.2, 1.9, -0.6]} rotation-y={Math.PI / 2} rotation-x={-0.12} scale={[1.05, 1.48, 1]}><planeGeometry /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
      {/* The totals, on a board over the sign */}
      <Bake>{[-1.5, 1.5].map((z) => <Cyl key={z} s={[0.08, 1.3, 0.08]} at={[-0.8, 4.1, z]} c="#ffe9c2" />)}<Box s={[0.1, 1.2, 3.4]} at={[-0.84, 4.25, 0]} c="#10141f" /></Bake>
      <mesh position={[-0.78, 4.25, 0]} rotation-y={Math.PI / 2} scale={[3.3, 1.13, 1]}><planeGeometry /><meshBasicMaterial map={top} toneMapped={false} /></mesh>
    </>
  )
}

/** A lectern by the gate with a small screen on its sloped top. Walking up opens the stats. */
function StatsKiosk() {
  const tex = useBoard(512, 360, 'kiosk', (g) => {
    g.fillStyle = '#10141f'
    g.fillRect(0, 0, 512, 360)
    g.fillStyle = '#c07bff'
    g.fillRect(0, 0, 512, 14)
    g.fillStyle = '#fff6bd'
    fitText(g, 'Fest in numbers', 256, 120, 460, 90, 70)
    g.fillStyle = '#ffffffcc'
    fitText(g, 'Walk up to see who is here,', 256, 220, 460, 46, 38, 600)
    fitText(g, 'wishes, snaps and more', 256, 272, 460, 46, 38, 600)
  })
  return (
    <>
      <Bake>
        <Box s={[0.7, 0.08, 0.5]} at={[0, 0.04, 0]} c="#3a3f4a" />
        <Box s={[0.34, 1.05, 0.26]} at={[0, 0.6, -0.04]} c="#1d2230" />
        <Box s={[0.82, 0.06, 0.62]} at={[0, 1.18, 0]} rotation-x={0.5} c="#3a3f4a" />
        <Box s={[0.36, 0.04, 0.04]} at={[0, 0.98, 0.1]} c="#c07bff" glow={1} />
      </Bake>
      <mesh position={[0, 1.22, 0.02]} rotation-x={-Math.PI / 2 + 0.5} scale={[0.74, 0.52, 1]}><planeGeometry /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    </>
  )
}

/** The three social banners, the stats board on the pit gate, the stats stand beside it, the charity booth in the photobooth and the tree's own numbers. Placed in shared/biz.ts. */
export function FestInfo() {
  return (
    <group>
      {SOCIAL_SPOTS.map((s) => <group key={s.id} position={[s.x, 0, s.z]} rotation-y={s.ry} scale={s.id === 'discord' ? 1.3 : 1}><SocialBanner id={s.id} /></group>)}
      <group position={[STATS_BOARD.x, 0, STATS_BOARD.z]} rotation-y={STATS_BOARD.ry}><StatsBoard /></group>
      <group position={[STATS_KIOSK.x, 0, STATS_KIOSK.z]} rotation-y={STATS_KIOSK.ry}><StatsKiosk /></group>
      <group position={[DONATION_BOOTH.x, 0, DONATION_BOOTH.z]} rotation-y={DONATION_BOOTH.ry - Math.PI / 2}><DonationBooth /></group>
      <group position={[TREE_STATS.x, 0, TREE_STATS.z]} rotation-y={TREE_STATS.ry}><TreeStats /></group>
    </group>
  )
}


/** Product photos, cropped square once and shared by every frame that shows them. */
const productTex = new Map<string, Promise<THREE.Texture | null>>()
function squareTex(url: string) {
  let p = productTex.get(url)
  if (!p) {
    p = loadLogo(url).then((img) => {
      if (!img) return null
      const S = 256
      const c = document.createElement('canvas')
      c.width = c.height = S
      const g = c.getContext('2d')!
      const side = Math.min(img.width, img.height)
      g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    })
    productTex.set(url, p)
  }
  return p
}
function useSquare(url: string) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let live = true
    void squareTex(url).then((t) => { if (live) setTex(t) })
    return () => { live = false }
  }, [url])
  return tex
}

/** On the two side walls, facing in: four framed pictures. */
const WALL_SPOTS: { x: number; z: number; ry: number }[] = [
  { x: -H + 0.06, z: -2.3, ry: Math.PI / 2 }, { x: -H + 0.06, z: -0.5, ry: Math.PI / 2 },
  { x: H - 0.06, z: -2.3, ry: -Math.PI / 2 }, { x: H - 0.06, z: -0.5, ry: -Math.PI / 2 },
]
/** Standing on the counter, either side of the owner, leaning back a little toward the customers. */
const COUNTER_SPOTS = [-2.9, -1.75, 1.75, 2.9]

function WallFrame({ url, at, color }: { url: string; at: { x: number; z: number; ry: number }; color: string }) {
  const tex = useSquare(url)
  if (!tex) return null
  return (
    <group position={[at.x, 1.95, at.z]} rotation-y={at.ry}>
      <mesh position={[0, 0, 0.01]}><boxGeometry args={[1.2, 1.2, 0.04]} /><meshLambertMaterial color={color} /></mesh>
      <mesh position={[0, 0, 0.035]}><planeGeometry args={[1.06, 1.06]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    </group>
  )
}
function CounterFrame({ url, x }: { url: string; x: number }) {
  const tex = useSquare(url)
  if (!tex) return null
  return (
    <group position={[x, 1.19, H - 0.62]} rotation-x={-0.18}>
      <mesh position={[0, 0.3, -0.02]}><boxGeometry args={[0.62, 0.62, 0.04]} /><meshLambertMaterial color="#2a2f38" /></mesh>
      <mesh position={[0, 0.3, 0.005]}><planeGeometry args={[0.54, 0.54]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    </group>
  )
}

/**
 * A stall's own product photos: framed on the side walls and standing on the counter. The first
 * four go on the walls; the counter shows the next ones, or the same ones again when there are few.
 */
export function ProductDisplay({ s, front = true }: { s: StallInfo; front?: boolean }) {
  const pics = s.products.map((p) => p.img).filter((u): u is string => !!u)
  if (s.test) return null
  if (!pics.length) return <Goods category={s.category} c={s.color} front={front} />
  const wall = pics.slice(0, WALL_SPOTS.length)
  const rest = pics.length > WALL_SPOTS.length ? pics.slice(WALL_SPOTS.length) : pics
  return (
    <group>
      <Goods category={s.category} c={s.color} counter={Math.min(rest.length, COUNTER_SPOTS.length)} wall={wall.length} front={front} />
      {wall.map((u, i) => <WallFrame key={`w${i}`} url={u} at={WALL_SPOTS[i]} color={s.color} />)}
      {COUNTER_SPOTS.slice(0, rest.length).map((x, i) => <CounterFrame key={`c${i}`} url={rest[i]} x={x} />)}
    </group>
  )
}
