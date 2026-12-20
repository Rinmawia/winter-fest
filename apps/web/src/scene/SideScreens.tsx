import { useFrame } from '@react-three/fiber'
import { AD_CONTACT, AD_HEADLINE, type Ad, camAd, screenAd, type Donation, SIDE_SCREEN, type StallInfo, SUPER_TIERS } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { serverNow } from '../lib/runtime.ts'
import { get } from '../lib/store.ts'
import { useBiz } from '../lib/biz.ts'
import { drawLogo, loadLogo } from './BizScene.tsx'
import { currentShot, feed } from './feed.ts'
import { FONT, fitText, makeCanvas } from './prims.tsx'

type Slot = 'cam' | 'super' | 'ad' | 'charity'
/** The house card on the ad screen takes turns with the charity drive's numbers, ten seconds each. */
const CHARITY_MS = 10_000
/** Pictures that finished loading, for ads and super chats. The card is drawn again once one arrives. */
const ready = new Map<string, HTMLImageElement | null>()
const want = (src: string | null | undefined) => {
  if (!src) return null
  if (!ready.has(src)) { ready.set(src, null); void loadLogo(src).then((img) => ready.set(src, img)) }
  return ready.get(src) ?? null
}
/**
 * Which paid ad is on, if any. The ad screen gives every running ad a turn, with the house card in
 * between; the camera screen hands over to an ad for ten seconds of every minute.
 */
function adNow(now: number, cam: boolean): { ad: Ad; s: StallInfo } | null {
  const stalls = get().stalls
  const ads = useBiz.getState().ads.filter((a) => now >= a.from && now < a.until).map((ad) => ({ ad, s: stalls.find((x) => x.n === ad.n)! })).filter((x) => x.s)
  if (!ads.length) return null
  const i = cam ? camAd(now, ads.length) : screenAd(now, ads.length)
  return i === null ? null : ads[i]
}
const W = 960
const H = 540

/** Ads on the left, the camera on the right. A super chat borrows the ad screen while it is in the sky. */
export function SideScreens() {
  return <><SideScreen side={-1} slot="ad" /><SideScreen side={1} slot="cam" /></>
}
const live: Record<string, boolean> = {}
const inView: Record<string, boolean> = {}
const look = new THREE.Vector3()
const to = new THREE.Vector3()
/** Rough on purpose: near the edge of the view it still counts as seen. */
const facing = (c: THREE.Camera, p: THREE.Vector3) => c.getWorldDirection(look).dot(to.copy(p).sub(c.position).normalize()) > 0.35

function SideScreen({ side, slot: own }: { side: 1 | -1; slot: 'cam' | 'ad' }) {
  const group = useRef<THREE.Group>(null!)
  const cv = useMemo(() => makeCanvas(W, H), [])
  const card = useRef<THREE.Mesh>(null!)
  const cam = useRef<THREE.Mesh>(null!)
  const drawn = useRef('')
  useEffect(() => {
    const g = group.current
    feed.hide.add(g)
    return () => void feed.hide.delete(g)
  }, [])
  useFrame(({ camera }) => {
    const now = serverNow()
    const sc = own === 'ad' ? (get().supers.find((x) => now >= x.startAt && now < x.startAt + x.seconds * 1000) ?? null) : null
    const paid = sc ? null : adNow(now, own === 'cam')
    const donation = useBiz.getState().donation
    const slot: Slot = sc ? 'super' : paid ? 'ad' : own === 'ad' && donation.goal > 0 && Math.floor(now / CHARITY_MS) % 2 === 1 ? 'charity' : own
    live[side] = slot === 'cam'
    feed.on = Boolean(live[1] || live[-1])
    inView[side] = slot === 'cam' && facing(camera, group.current.position)
    feed.seen = Boolean(inView[1] || inView[-1])
    cam.current.visible = slot === 'cam'
    // The card is redrawn only when its content changes
    const who = slot === 'cam' ? currentShot().name : ''
    const pic = slot === 'super' ? want(sc?.img) : slot === 'ad' ? want(paid?.s.logo) : null
    const k = slot === 'charity' ? `charity${donation.raised}|${donation.goal}|${donation.donors}|${donation.cause}` : slot === 'cam' ? `cam${who}` : slot === 'super' ? `super${sc?.id ?? 0}${pic ? 'i' : ''}` : paid ? `ad${paid.ad.id}${paid.s.name}${pic ? 'i' : ''}` : 'ad'
    if (k === drawn.current) return
    drawn.current = k
    if (slot === 'charity') drawCharity(cv.g, donation)
    else if (paid && slot === 'ad') drawAd(cv.g, paid.ad, paid.s, pic)
    else draw(cv.g, slot, who, sc, pic)
    cv.tex.needsUpdate = true
  })
  return (
    <group ref={group} position={[side * SIDE_SCREEN.x, SIDE_SCREEN.y, SIDE_SCREEN.z]} rotation-y={-side * SIDE_SCREEN.tilt}>
      <mesh ref={card} scale={[SIDE_SCREEN.w, SIDE_SCREEN.h, 1]}>
        <planeGeometry />
        <meshBasicMaterial map={cv.tex} toneMapped={false} fog={false} />
      </mesh>
      {/* The feed covers everything but the caption strip at the bottom */}
      <mesh ref={cam} position={[0, SIDE_SCREEN.h * 0.075, 0.02]} scale={[SIDE_SCREEN.w, SIDE_SCREEN.h * 0.85, 1]}>
        <planeGeometry />
        <meshBasicMaterial map={feed.target.texture} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}

/** The charity drive: how much is raised, a progress bar, and where the booth is. */
function drawCharity(g: CanvasRenderingContext2D, d: Donation) {
  const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`
  g.fillStyle = '#10141f'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#ff9fc2'
  fitText(g, d.cause, W / 2, 70, W - 80, 70, 52, 800)
  g.fillStyle = '#ffffff'
  fitText(g, `${inr(d.raised)} raised`, W / 2, 190, W - 80, 140, 120, 900)
  const pct = Math.min(1, d.raised / Math.max(1, d.goal))
  g.fillStyle = '#2a3142'
  g.beginPath(); g.roundRect(60, 284, W - 120, 46, 23); g.fill()
  g.fillStyle = '#2fb58a'
  g.beginPath(); g.roundRect(60, 284, Math.max(46, (W - 120) * pct), 46, 23); g.fill()
  g.fillStyle = '#ffd166'
  fitText(g, `${Math.round(pct * 100)}% of ${inr(d.goal)} · ${d.donors.toLocaleString('en-IN')} ${d.donors === 1 ? 'donor' : 'donors'}`, W / 2, 384, W - 80, 60, 46, 700)
  g.fillStyle = '#8a1c2b'
  g.fillRect(0, H - 64, W, 64)
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `700 32px ${FONT}`
  g.fillText('Chip in at the support booth in the photobooth', W / 2, H - 32, W - 56)
}

/** A business ad: logo, name, its line, and where to find the stall. */
function drawAd(g: CanvasRenderingContext2D, ad: Ad, s: StallInfo, logo: HTMLImageElement | null) {
  const c = new THREE.Color(s.color).multiplyScalar(0.5)
  g.fillStyle = `#${c.getHexString()}`
  g.fillRect(0, 0, W, H)
  let x = 40
  if (logo) {
    drawLogo(g, logo, 40, 90, 250)
    x = 325
  }
  const w = W - x - 40
  g.fillStyle = '#07131ed9'
  g.beginPath()
  g.roundRect(x - 14, 70, w + 28, 340, 24)
  g.fill()
  g.fillStyle = '#ffffff'
  fitText(g, s.name, x + w / 2, ad.text || s.tagline ? 160 : 220, w - 24, 150, 78, 800)
  if (ad.text || s.tagline) {
    g.fillStyle = '#fff6bd'
    fitText(g, ad.text || s.tagline, x + w / 2, 315, w - 24, 175, 70, 650)
  }
  g.fillStyle = '#0008'
  g.fillRect(0, H - 64, W, 64)
  g.fillStyle = '#ffffff'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.font = `700 32px ${FONT}`
  g.fillText(`Visit stall ${s.n + 1}`, 28, H - 32)
  g.textAlign = 'right'
  g.font = `600 26px ${FONT}`
  g.fillText('Ad', W - 28, H - 32)
}

function draw(g: CanvasRenderingContext2D, slot: Slot, who: string, sc: ReturnType<typeof get>['supers'][number] | null, pic: HTMLImageElement | null = null) {
  const bg = (c: string) => { g.fillStyle = c; g.fillRect(0, 0, W, H) }
  if (slot === 'cam') {
    bg('#c83313')
    g.fillStyle = '#ffffff'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `800 42px ${FONT}`
    g.fillText('Stage cam', 28, H - 36)
    g.textAlign = 'right'
    g.font = `600 42px ${FONT}`
    g.fillText(who, W - 28, H - 36, W / 2)
  } else if (slot === 'super') {
    const color = SUPER_TIERS.find((t) => t.id === sc?.tier)?.color ?? '#ffb84d'
    bg(color)
    g.fillStyle = '#0f1d2b'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = `800 46px ${FONT}`
    g.fillText(sc ? sc.name : 'Super chat', 40, 60, W - 80)
    g.fillRect(40, 100, W - 80, 6)
    if (pic) {
      drawLogo(g, pic, 40, 130, 330)
      fitText(g, sc ? sc.text : '', 410 + (W - 450) / 2, 300, W - 470, 330, 110, 900)
    } else fitText(g, sc ? sc.text : 'Put your words in the sky', W / 2, 300, W - 90, 330, 130, 900)
  } else {
    bg('#0f372e')
    g.strokeStyle = '#fff6bd'
    g.lineWidth = 10
    g.setLineDash([34, 22])
    g.strokeRect(22, 22, W - 44, H - 44)
    g.setLineDash([])
    g.fillStyle = '#fff6bd'
    fitText(g, AD_HEADLINE, W / 2, 200, W - 130, 250, 120, 900)
    g.fillStyle = '#eef4f7'
    fitText(g, AD_CONTACT, W / 2, 400, W - 130, 80, 56, 600)
  }
}
