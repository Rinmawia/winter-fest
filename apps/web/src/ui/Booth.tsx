import { Anim, BOOTH_CAM, BOOTH_MAX, BOOTH_PRINTS, BOOTH_SPOT, BOOTH_TICK_MS, type BoothFrame, type BoothPod, type BoothPrint, STRIP_GAP_MS, STRIP_SHOTS, WALL_IMG_MAX, boothPairs, boothShuffle } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { playEmote } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
import { addShot } from '../lib/gallery.ts'
import { send } from '../lib/net.ts'
import { savePhoto, sharePhoto, shrinkAny, wallPrint } from '../lib/photo.ts'
import { leavePod, takePlace } from '../lib/pod.ts'
import { boothView, cam, capture, emote, ents, me, serverNow } from '../lib/runtime.ts'
import { isContact, useStore } from '../lib/store.ts'
import { FONT } from '../scene/prims.tsx'
import { Face } from './Face.tsx'
import { Icon } from './Icon.tsx'
import { SendTray, ShareTray } from './PhotoTrays.tsx'
import { sendPhoto } from './Snap.tsx'

/**
 * The official photo: the booth's own camera on its stand, looking at the platform. Pick a frame and
 * a print, count down from three, then save it, keep it in the gallery, or hang it on the wall.
 */
export type Frame = BoothFrame
export const FRAMES: { id: Frame; name: string }[] = [
  { id: 'none', name: 'Clean' }, { id: 'snow', name: 'Snowfall' }, { id: 'lights', name: 'Fairy lights' }, { id: 'hearts', name: 'Hearts' }, { id: 'gold', name: 'Gold' },
]
type Print = BoothPrint
/** The zoom of each strip shot, from the whole platform to a close-up. The camera never moves. */
const STRIP_ZOOM = [1, 1.2, 1.4, 1.65]

const day = () => new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
/** Draws a frame over a photo of any size. Used for the live view and the final print alike. */
export function drawFrame(g: CanvasRenderingContext2D, w: number, h: number, f: Frame) {
  const u = Math.min(w, h) / 100
  g.save()
  if (f === 'snow') {
    const k = g.createLinearGradient(0, 0, 0, h * 0.22)
    k.addColorStop(0, 'rgba(255,255,255,.55)'); k.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = k; g.fillRect(0, 0, w, h * 0.22)
    g.fillStyle = '#fff'
    for (let i = 0; i < 70; i++) {
      const x = (i * 97.3) % w
      const y = (i * 53.7) % h
      if (y > h * 0.3 && x > w * 0.12 && x < w * 0.88) continue
      g.globalAlpha = 0.5 + (i % 4) * 0.12
      flake(g, x, y, u * (0.8 + (i % 3) * 0.6))
    }
    g.globalAlpha = 1
    // A drift along the bottom
    g.beginPath(); g.moveTo(0, h)
    for (let x = 0; x <= w; x += w / 12) g.lineTo(x, h - u * (5 + Math.sin(x * 0.02) * 2.5))
    g.lineTo(w, h); g.fill()
  } else if (f === 'lights') {
    const C = ['#ffd166', '#ff5d8f', '#5fd3ff', '#5ff0b0', '#ffb84d']
    const strand = (y0: number, sag: number) => {
      g.strokeStyle = '#1c2a24'; g.lineWidth = u * 0.5
      g.beginPath()
      for (let i = 0; i <= 40; i++) { const t = i / 40; const x = t * w; const y = y0 + Math.sin(t * Math.PI * 3) ** 2 * sag; i ? g.lineTo(x, y) : g.moveTo(x, y) }
      g.stroke()
      for (let i = 0; i < 18; i++) {
        const t = (i + 0.5) / 18; const x = t * w; const y = y0 + Math.sin(t * Math.PI * 3) ** 2 * sag + u * 1.6
        const c = C[i % C.length]
        const glow = g.createRadialGradient(x, y, 0, x, y, u * 4.5)
        glow.addColorStop(0, c); glow.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = glow; g.beginPath(); g.arc(x, y, u * 4.5, 0, 7); g.fill()
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, u * 0.9, u * 1.3, 0, 0, 7); g.fill()
      }
    }
    strand(u * 2, u * 6)
    strand(h - u * 12, u * 5)
  } else if (f === 'hearts') {
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75)
    v.addColorStop(0, 'rgba(255,93,143,0)'); v.addColorStop(1, 'rgba(255,93,143,.45)')
    g.fillStyle = v; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 26; i++) {
      const edge = i % 4
      const t = ((i * 37) % 100) / 100
      const x = edge === 0 ? t * w : edge === 1 ? w - u * 5 : edge === 2 ? t * w : u * 5
      const y = edge === 0 ? u * 5 : edge === 1 ? t * h : edge === 2 ? h - u * 5 : t * h
      g.fillStyle = ['#ff5d8f', '#ff8fb8', '#ffffff', '#e5383b'][i % 4]
      heart(g, x, y, u * (2.4 + (i % 3) * 1.3), (i % 5) * 0.2 - 0.4)
    }
  } else if (f === 'gold') {
    g.strokeStyle = '#f2c14e'; g.lineWidth = u * 2.4
    g.strokeRect(u * 3, u * 3, w - u * 6, h - u * 6)
    g.strokeStyle = '#fff2c4'; g.lineWidth = u * 0.5
    g.strokeRect(u * 5.4, u * 5.4, w - u * 10.8, h - u * 10.8)
    for (const [x, y] of [[u * 5.4, u * 5.4], [w - u * 5.4, u * 5.4], [u * 5.4, h - u * 5.4], [w - u * 5.4, h - u * 5.4]]) {
      g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(x, y, u * 2.2, 0, 7); g.fill()
      g.fillStyle = '#fff2c4'; star(g, x, y, u * 1.4)
    }
    g.fillStyle = '#f2c14e'; g.font = `italic 700 ${u * 6}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    g.shadowColor = '#000a'; g.shadowBlur = u
    g.fillText('Winter Fest', w / 2, h - u * 9)
  }
  g.restore()
}
function flake(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save(); g.translate(x, y); g.strokeStyle = '#fff'; g.lineWidth = r * 0.28; g.lineCap = 'round'
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 1.6); g.moveTo(-r * 0.5, -r * 1.2); g.lineTo(0, -r * 0.8); g.lineTo(r * 0.5, -r * 1.2); g.stroke() }
  g.restore()
}
function heart(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath()
  g.moveTo(0, r * 0.9); g.bezierCurveTo(-r * 1.6, -r * 0.2, -r * 0.7, -r * 1.4, 0, -r * 0.5); g.bezierCurveTo(r * 0.7, -r * 1.4, r * 1.6, -r * 0.2, 0, r * 0.9)
  g.fill(); g.restore()
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath()
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const k = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k) }
  g.fill()
}

/** The finished print: a photo with its frame, and for a polaroid the white card and a handwritten line. */
function develop(photo: HTMLCanvasElement, f: Frame, print: Print, name: string): HTMLCanvasElement {
  const shot = document.createElement('canvas')
  shot.width = photo.width
  shot.height = photo.height
  const s = shot.getContext('2d')!
  s.drawImage(photo, 0, 0)
  drawFrame(s, shot.width, shot.height, f)
  if (print === 'portrait') {
    s.fillStyle = '#ffffffdd'; s.font = `700 ${shot.width * 0.04}px ${FONT}`; s.textAlign = 'right'; s.textBaseline = 'alphabetic'
    s.shadowColor = '#000a'; s.shadowBlur = 8
    if (f === 'gold') {
      // The gold frame signs "Winter Fest" bottom center: the name goes just above it
      const u = Math.min(shot.width, shot.height) / 100
      s.textAlign = 'center'; s.font = `700 ${u * 4.2}px ${FONT}`
      s.fillText(name, shot.width / 2, shot.height - u * 17, shot.width * 0.8)
      return shot
    }
    s.fillText(name, shot.width * 0.95, shot.height * 0.925, shot.width * 0.8)
    s.font = `500 ${shot.width * 0.03}px ${FONT}`
    s.fillText(`Winter Fest · ${day()}`, shot.width * 0.95, shot.height * 0.965)
    return shot
  }
  const pad = 60
  const c = document.createElement('canvas')
  c.width = shot.width + pad * 2
  c.height = shot.height + pad + 250
  const g = c.getContext('2d')!
  g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(shot, pad, pad)
  g.strokeStyle = '#0000001a'; g.lineWidth = 2; g.strokeRect(pad, pad, shot.width, shot.height)
  g.fillStyle = '#2b2b38'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = `italic 600 64px 'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive`
  g.fillText(`${name} at Winter Fest`, c.width / 2, shot.height + pad + 105)
  g.font = `500 36px ${FONT}`; g.fillStyle = '#6b6b78'
  g.fillText(day(), c.width / 2, shot.height + pad + 180)
  return c
}

/** A photo strip: the shots one under another on a cream card, each in the same frame, like a booth at a fair. */
function developStrip(photos: HTMLCanvasElement[], f: Frame, name: string): { c: HTMLCanvasElement; cover: HTMLCanvasElement } {
  const W = 560
  const H = Math.round((W * 3) / 4)
  const pad = 36
  const gap = 22
  const foot = 170
  const c = document.createElement('canvas')
  let cover = c
  c.width = W + pad * 2
  c.height = pad + photos.length * (H + gap) - gap + foot
  const g = c.getContext('2d')!
  g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, c.width, c.height)
  photos.forEach((p, i) => {
    const shot = document.createElement('canvas')
    shot.width = W
    shot.height = H
    const s = shot.getContext('2d')!
    // Fill the 4:3 window from the middle of whatever the camera gave
    const k = Math.max(W / p.width, H / p.height)
    s.drawImage(p, (W - p.width * k) / 2, (H - p.height * k) / 2, p.width * k, p.height * k)
    drawFrame(s, W, H, f)
    if (!i) cover = shot
    const y = pad + i * (H + gap)
    g.drawImage(shot, pad, y)
    g.strokeStyle = '#0000001a'; g.lineWidth = 2; g.strokeRect(pad, y, W, H)
  })
  g.fillStyle = '#2b2b38'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = `italic 600 50px 'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive`
  g.fillText(`${name} at Winter Fest`, c.width / 2, c.height - foot + 70, c.width - 40)
  g.font = `500 30px ${FONT}`; g.fillStyle = '#6b6b78'
  g.fillText(day(), c.width / 2, c.height - foot + 128)
  // The wall keeps the strip's shape, see wallPrint
  return { c, cover }
}

/** Poses for strip shots: the free selfie poses and a few emotes that read well in a still. */
const STRIP_POSES = [Anim.heart, Anim.fingerHeart, Anim.kpeace, Anim.hairTouch, Anim.wave, Anim.cheer, Anim.dance, Anim.disco, Anim.bounce, Anim.salsa]
/** Holding hands, one arm is taken: these use the free one, the right for whoever leads and the left for the other. */
const LEAD_POSES = [Anim.wave, Anim.cheer, Anim.dance, Anim.disco, Anim.bounce, Anim.salsa]
const LED_POSES = [Anim.heart, Anim.fingerHeart, Anim.kpeace, Anim.hairTouch, Anim.cheer, Anim.bounce]
/** On someone's shoulders. */
const RIDER_POSES = [Anim.wave, Anim.cheer, Anim.heart, Anim.fingerHeart, Anim.kpeace, Anim.hairTouch]
/** When each shot is taken, from the start of the shoot. */
const shotAt = (i: number) => 3 * BOOTH_TICK_MS + i * (2 * BOOTH_TICK_MS + STRIP_GAP_MS)

/** The photobooth pod: wait inside for friends, invite people, then start. The live view only shows for the shoot. */
export function Booth() {
  const pod = useStore((s) => s.pod)
  const myId = useStore((s) => s.myId)
  const [done, setDone] = useState<{ c: HTMLCanvasElement; url: string } | null>(null)
  const [inviting, setInviting] = useState(false)
  // Let go of the shown print's blob when it is replaced or the booth closes
  useEffect(() => () => { if (done?.url.startsWith('blob:')) URL.revokeObjectURL(done.url) }, [done])
  if (!pod?.members.includes(myId)) return <div className="cam booth"><div className="booth-bar pod-panel"><p>Stepping into the photobooth…</p></div></div>
  if (done) return <Print done={done} onRetake={() => setDone(null)} />
  if (pod.state === 'shooting') return <Shoot key={pod.at} pod={pod} onDone={(c) => c.toBlob((b) => setDone({ c, url: b ? URL.createObjectURL(b) : c.toDataURL('image/jpeg', 0.9) }), 'image/jpeg', 0.92)} />
  if (inviting) return <Invite onClose={() => setInviting(false)} />
  return <Pod pod={pod} onInvite={() => setInviting(true)} />
}

/**
 * The booth camera's live view, shaped like the chosen print, with the chosen frame (and for a portrait,
 * its caption) drawn over it. Shown while waiting, so changes are seen at once, and for the shoot.
 */
function LiveView({ pod, glass, label, children }: { pod: BoothPod; glass: React.RefObject<HTMLDivElement | null>; label: string; children?: React.ReactNode }) {
  const name = useStore((s) => s.players[s.myId]?.name ?? 'Me')
  const over = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const yaw = cam.yaw
    cam.booth = true
    cam.yaw = Math.atan2(BOOTH_CAM.x - BOOTH_SPOT.x, BOOTH_CAM.z - BOOTH_SPOT.z)
    return () => { cam.booth = false; cam.yaw = yaw; boothView.h = boothView.cy = 0; boothView.zoom = 1; boothView.pan.x = boothView.pan.y = 0 }
  }, [])
  useEffect(() => {
    const c = over.current
    const box = glass.current
    if (!c || !box) return
    const draw = () => {
      const r = box.getBoundingClientRect()
      boothView.cy = r.top + r.height / 2
      boothView.h = r.height
      c.width = r.width * devicePixelRatio
      c.height = r.height * devicePixelRatio
      const g = c.getContext('2d')!
      g.clearRect(0, 0, c.width, c.height)
      drawFrame(g, c.width, c.height, pod.frame)
      if (pod.print === 'portrait') {
        // The same caption the print gets
        const w = c.width
        const h = c.height
        g.save(); g.fillStyle = '#ffffffdd'; g.textBaseline = 'alphabetic'; g.shadowColor = '#000a'; g.shadowBlur = 8
        if (pod.frame === 'gold') {
          const u = Math.min(w, h) / 100
          g.textAlign = 'center'; g.font = `700 ${u * 4.2}px ${FONT}`; g.fillText(name, w / 2, h - u * 17, w * 0.8)
        } else {
          g.textAlign = 'right'; g.font = `700 ${w * 0.04}px ${FONT}`; g.fillText(name, w * 0.95, h * 0.925, w * 0.8)
          g.font = `500 ${w * 0.03}px ${FONT}`; g.fillText(`Winter Fest · ${day()}`, w * 0.95, h * 0.965)
        }
        g.restore()
      }
    }
    draw()
    const o = new ResizeObserver(draw)
    o.observe(box)
    return () => o.disconnect()
  }, [pod.frame, pod.print, name, glass])
  return (
    <div className={`cam-body ${pod.print}`}>
      <div className="glass" ref={glass}>
        <canvas ref={over} className="frame-over" aria-hidden="true" />
        {children}
        <span className="cam-mode">{label}</span>
      </div>
    </div>
  )
}

function StripSlots({ shots }: { shots: string[] }) {
  return (
    <div className="strip-slots" aria-label={`Strip: ${shots.length} of ${STRIP_SHOTS} photos`}>
      {Array.from({ length: STRIP_SHOTS }, (_, i) => <i key={i} className={shots[i] ? 'full' : ''}>{shots[i] ? <img src={shots[i]} alt="" /> : i + 1}</i>)}
    </div>
  )
}

/** Inside the pod, before the shoot: who is in, the print and frame everyone gets, and the buttons. */
function Pod({ pod, onInvite }: { pod: BoothPod; onInvite: () => void }) {
  const players = useStore((s) => s.players)
  const pick = (print: BoothPrint, frame: BoothFrame) => send({ t: 'podSet', print, frame })
  const glass = useRef<HTMLDivElement>(null)
  return (
    <div className="cam booth pre">
      <LiveView pod={pod} glass={glass} label="Preview" />
      <div className="booth-bar pod-panel" role="dialog" aria-label="Photobooth pod">
        <header className="pod-head"><b>Photobooth pod</b><small>{pod.members.length} of {BOOTH_MAX} inside</small></header>
        <ul className="pod-people">
          {pod.members.map((id) => <li key={id}><Face name={players[id]?.name ?? '?'} size={34} /><span>{players[id]?.name ?? 'Someone'}</span></li>)}
          {pod.members.length < BOOTH_MAX && <li className="pod-add"><button className="btn" onClick={onInvite}><Icon n="give" size={16} />Invite</button></li>}
        </ul>
        <div className="seg" role="radiogroup" aria-label="Print">
          {BOOTH_PRINTS.map((p) => <button key={p} role="radio" aria-checked={pod.print === p} onClick={() => pick(p, pod.frame)}>{p === 'polaroid' ? 'Polaroid' : p === 'portrait' ? 'Portrait' : 'Strip'}</button>)}
        </div>
        {pod.print === 'strip' && <StripSlots shots={[]} />}
        <div className="chips" role="radiogroup" aria-label="Frame">
          {FRAMES.map((f) => <button key={f.id} role="radio" aria-checked={pod.frame === f.id} onClick={() => pick(pod.print, f.id)}>{f.name}</button>)}
        </div>
        <p className="small">{pod.print === 'strip' ? `A strip is ${STRIP_SHOTS} photos. Everyone swaps places and poses between them.` : 'Wait for friends, or start now. Everyone inside gets the photo.'}</p>
        <div className="pod-go">
          <button className="btn" onClick={leavePod}>Exit</button>
          <button className="btn primary" onClick={() => send({ t: 'pod', do: 'start' })}><Icon n="camera" size={18} />Start</button>
        </div>
      </div>
    </div>
  )
}

/** People to ask in: your contacts first, then everyone else here, nearest first. */
function Invite({ onClose }: { onClose: () => void }) {
  const players = useStore((s) => s.players)
  const pod = useStore((s) => s.pod)
  const myId = useStore((s) => s.myId)
  const state = useStore.getState()
  const [asked, setAsked] = useState<string[]>([])
  const [q, setQ] = useState('')
  const far = (id: string) => { const e = ents.get(id); return e ? Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) : 1e9 }
  const list = Object.values(players)
    .filter((p) => p.id !== myId && !pod?.members.includes(p.id) && !state.blocked.includes(p.id) && p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .map((p) => ({ p, contact: isContact(state, p.tag), d: far(p.id) }))
    .sort((a, b) => Number(b.contact) - Number(a.contact) || a.d - b.d)
    .slice(0, 60)
  return (
    <div className="cam booth">
      <section className="booth-bar pod-panel pod-invite" aria-label="Invite to the photobooth">
        <header className="pod-head"><button className="cam-btn" aria-label="Back" onClick={onClose}><Icon n="back" /></button><b>Invite to the photobooth</b></header>
        <input className="pod-search" value={q} placeholder="Search names" aria-label="Search names" onChange={(e) => setQ(e.target.value)} />
        <ul>
          {list.map(({ p, contact }) => (
            <li key={p.id}>
              <Face name={p.name} size={34} />
              <span><b>{p.name}</b>{contact && <small>Contact</small>}</span>
              <button className="btn primary" disabled={asked.includes(p.id)} onClick={() => { send({ t: 'podInvite', to: p.id }); setAsked([...asked, p.id]) }}>{asked.includes(p.id) ? 'Invited' : 'Invite'}</button>
            </li>
          ))}
          {!list.length && <li className="small">Nobody to invite right now.</li>}
        </ul>
        <p className="small">If they say yes, they come straight into the booth.</p>
      </section>
    </div>
  )
}

/**
 * The shoot, the same on every phone in the pod: a countdown from three on the server clock, then
 * the photo. A strip takes four, and between them everyone swaps places and strikes a new pose.
 */
function Shoot({ pod, onDone }: { pod: BoothPod; onDone: (c: HTMLCanvasElement) => void }) {
  const name = useStore((s) => s.players[s.myId]?.name ?? 'Me')
  const myId = useStore((s) => s.myId)
  const glass = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)
  const [blink, setBlink] = useState(false)
  const [thumbs, setThumbs] = useState<string[]>([])
  const strip = pod.print === 'strip'
  const shots = strip ? STRIP_SHOTS : 1
  useEffect(() => {
    const photos: HTMLCanvasElement[] = []
    let posed = -1
    let ended = false
    const t = setInterval(() => {
      const e = serverNow() - pod.at
      const i = photos.length
      if (ended || i >= shots) return
      // Each shot: take your place and pose as the count starts
      if (posed < i) {
        posed = i
        const n = pod.members.length
        const mine = pod.members.indexOf(myId)
        const { pose } = boothShuffle(pod.seed, i, n)[Math.max(0, mine)]
        takePlace(pod.seed, i)
        const pairs = boothPairs(pod.members, useStore.getState().links)
        const held = pairs.find((l) => l.leader === myId || l.follower === myId)
        const led = held?.follower === myId
        const poses = !held ? STRIP_POSES : held.kind === 'hands' ? (led ? LED_POSES : LEAD_POSES) : led ? RIDER_POSES : null
        // Every photo, strip or not, gets fresh places and poses (alone, just a pose). Carrying someone takes both arms
        if (!poses) emote.until = 0
        else playEmote(poses[pose % poses.length], (i ? 2 : 3) * BOOTH_TICK_MS + STRIP_GAP_MS + 600)
        // Close-ups only go as close as a crowd allows
        boothView.zoom = strip ? 1 + (STRIP_ZOOM[i % STRIP_ZOOM.length] - 1) * (pairs.some((l) => l.kind === 'carry') ? 0.2 : n <= 2 ? 1 : n <= 4 ? 0.5 : 0.2) : 1
      }
      const left = shotAt(i) - e
      const c = Math.ceil(left / BOOTH_TICK_MS)
      setCount((v) => { if (c > 0 && c !== v) blip('tap'); return c > 0 ? c : 0 })
      if (left > 0) return
      const box = glass.current
      const photo = box ? capture.take?.(box.getBoundingClientRect()) : undefined
      if (!photo) { ended = true; return }
      blip('shutter')
      setBlink(true)
      setTimeout(() => setBlink(false), 160)
      photos.push(photo)
      if (strip) setThumbs((v) => [...v, shrinkAny(photo, 160)])
      if (photos.length < shots) return
      ended = true
      boothView.zoom = 1
      const c2 = strip ? developStrip(photos, pod.frame, name).c : develop(photos[0], pod.frame, pod.print, name)
      setTimeout(() => void addShot(shrinkAny(c2, 1080), 'booth'), 50)
      setTimeout(() => onDone(c2), 350)
    }, 60)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="cam booth">
      <LiveView pod={pod} glass={glass} label="Official photo">
        {blink && <div className="blink" />}
        {count > 0 && <b key={`${thumbs.length}-${count}`} className="count">{count}</b>}
        {strip && <span className="strip-n">Photo {Math.min(thumbs.length + 1, STRIP_SHOTS)} of {STRIP_SHOTS}</span>}
      </LiveView>
      <div className="booth-bar">
        {strip ? <StripSlots shots={thumbs} /> : <p className="small">Smile! Everyone in the pod is in this one.</p>}
      </div>
    </div>
  )
}

function Print({ done, onRetake }: { done: { c: HTMLCanvasElement; url: string }; onRetake: () => void }) {
  const [hung, setHung] = useState(false)
  const [tray, setTray] = useState<'send' | 'share' | null>(null)
  const hang = () => {
    if (hung) return
    setHung(true)
    send({ t: 'hang', img: wallPrint(done.c, WALL_IMG_MAX) })
    blip('good')
  }
  return (
    <div className="cam edit booth" role="dialog" aria-label="Your photo">
      <div className="booth-print">
        <img className={done.c.height > done.c.width * 1.6 ? 'strip' : undefined} src={done.url} alt="Your photobooth photo" />
        <p className="small">Saved to your gallery.</p>
        <div className="row">
          <button className="btn" onClick={onRetake}><Icon n="back" size={18} />Another one</button>
          <button className="btn" disabled={hung} onClick={hang}><Icon n="gallery" size={18} />{hung ? 'On the wall' : 'Hang on the wall'}</button>
          <button className="btn" onClick={() => setTray('share')}><Icon n="share" size={18} />Share</button>
          <button className="btn primary" onClick={() => setTray('send')}><Icon n="send" size={18} />Send</button>
        </div>
        <button className="btn ghost" onClick={leavePod}>Done, step out</button>
      </div>
      {tray === 'send' && <SendTray onPick={(as) => void sendPhoto(done.c, 'booth', as)} onClose={() => setTray(null)} />}
      {tray === 'share' && <ShareTray onShare={() => void sharePhoto(done.c, 'Photobooth photo at Winter Fest')} onDownload={() => void savePhoto(done.c)} onClose={() => setTray(null)} />}
    </div>
  )
}
