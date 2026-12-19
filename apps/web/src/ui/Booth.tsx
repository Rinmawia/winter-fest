import { BOOTH_CAM, BOOTH_SPOT, WALL_IMG_MAX } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { EMOTES, playEmote } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
import { addShot } from '../lib/gallery.ts'
import { send } from '../lib/net.ts'
import { savePhoto, sharePhoto, shrinkAny, wallPrint } from '../lib/photo.ts'
import { boothView, cam, capture, me } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { FONT } from '../scene/prims.tsx'
import { Icon } from './Icon.tsx'
import { shareAsSnap } from './Snap.tsx'

/**
 * The official photo: the booth's own camera on its stand, looking at the platform. Pick a frame and
 * a print, count down from three, then save it, keep it in the gallery, or hang it on the wall.
 */
export type Frame = 'none' | 'snow' | 'lights' | 'hearts' | 'gold'
export const FRAMES: { id: Frame; name: string }[] = [
  { id: 'none', name: 'Clean' }, { id: 'snow', name: 'Snowfall' }, { id: 'lights', name: 'Fairy lights' }, { id: 'hearts', name: 'Hearts' }, { id: 'gold', name: 'Gold' },
]
type Print = 'polaroid' | 'portrait' | 'strip'
/** How many shots go on a polaroid strip, and the pause between them. */
export const STRIP_SHOTS = 4
const STRIP_GAP_MS = 2600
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
    if (f !== 'gold') s.fillText(`Winter Fest · ${day()}`, shot.width * 0.95, shot.height * 0.965)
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

export function Booth() {
  const name = useStore((s) => s.players[s.myId]?.name ?? 'Me')
  const [frame, setFrame] = useState<Frame>('lights')
  const [print, setPrint] = useState<Print>('polaroid')
  const [count, setCount] = useState(0)
  /** On a strip: which shot is next, from 1, while the strip is being taken. */
  const [took, setTook] = useState(0)
  const [blink, setBlink] = useState(false)
  const [done, setDone] = useState<{ c: HTMLCanvasElement; url: string; cover?: HTMLCanvasElement } | null>(null)
  const [hung, setHung] = useState(false)
  const glass = useRef<HTMLDivElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const yaw = cam.yaw
    cam.booth = true
    // Controls feel right from the booth camera, and the player turns to face it
    cam.yaw = Math.atan2(BOOTH_CAM.x - BOOTH_SPOT.x, BOOTH_CAM.z - BOOTH_SPOT.z)
    me.ry = Math.atan2(BOOTH_CAM.x - me.pos.x, BOOTH_CAM.z - me.pos.z)
    set({ bag: false, emotes: false })
    return () => { cam.booth = false; cam.yaw = yaw; boothView.h = boothView.cy = 0; boothView.zoom = 1; boothView.pan.x = boothView.pan.y = 0 }
  }, [])
  // The frame over the live view, redrawn when the frame or the window changes size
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
      drawFrame(g, c.width, c.height, frame)
    }
    draw()
    const o = new ResizeObserver(draw)
    o.observe(box)
    return () => o.disconnect()
  }, [frame, print, done])
  // Let go of the shown print's blob when it is replaced or the booth closes
  useEffect(() => () => { if (done?.url.startsWith('blob:')) URL.revokeObjectURL(done.url) }, [done])
  const flash = () => {
    blip('shutter')
    setBlink(true)
    setTimeout(() => setBlink(false), 160)
  }
  /** Counts down from three, then calls `then` with the photo. */
  const countdown = (from: number, then: (photo: HTMLCanvasElement | undefined) => void) => {
    let n = from
    setCount(n)
    blip('tap')
    const t = setInterval(() => {
      n--
      if (n > 0) { setCount(n); blip('tap'); return }
      clearInterval(t)
      setCount(0)
      // The booth may have been left during the count
      const box = glass.current
      then(box ? capture.take?.(box.getBoundingClientRect()) : undefined)
    }, 900)
  }
  const finish = (c: HTMLCanvasElement, cover?: HTMLCanvasElement) => {
    // A blob URL shows the print at once; the JPEG for the gallery is made after
    c.toBlob((b) => {
      setDone({ c, url: b ? URL.createObjectURL(b) : c.toDataURL('image/jpeg', 0.9), cover })
      setHung(false)
      setTimeout(() => void addShot(shrinkAny(c, 1080), 'booth'), 50)
    }, 'image/jpeg', 0.92)
  }
  /**
   * Every strip shot has its own pose and zoom, so the photos do not look alike. The camera stays where
   * it is: only the zoom changes, from wide to close.
   */
  const vary = (i: number) => {
    const em = EMOTES[Math.floor(Math.random() * EMOTES.length)]
    playEmote(em.code, 2600)
    boothView.zoom = STRIP_ZOOM[i % STRIP_ZOOM.length]
    boothView.pan.x = boothView.pan.y = 0
  }
  const shoot = () => {
    if (count || took) return
    if (print !== 'strip') {
      countdown(3, (photo) => {
        if (!photo) return
        flash()
        finish(develop(photo, frame, print, name))
      })
      return
    }
    // A strip: a few shots in a row, each with its own pose and zoom
    const shots: HTMLCanvasElement[] = []
    const next = (from: number) => {
      setTook(shots.length + 1)
      vary(shots.length)
      countdown(from, (photo) => {
        if (!photo) { setTook(0); return }
        flash()
        shots.push(photo)
        if (shots.length < STRIP_SHOTS) { setTimeout(() => next(2), STRIP_GAP_MS - 1800); return }
        setTook(0)
        boothView.zoom = 1
        boothView.pan.x = boothView.pan.y = 0
        const strip = developStrip(shots, frame, name)
        finish(strip.c, strip.cover)
      })
    }
    next(3)
  }
  const hang = () => {
    if (!done || hung) return
    setHung(true)
    send({ t: 'hang', img: wallPrint(done.c, WALL_IMG_MAX) })
    blip('good')
  }
  if (done) {
    return (
      <div className="cam edit booth" role="dialog" aria-label="Your photo">
        <div className="booth-print">
          <img className={done.c.height > done.c.width * 1.6 ? 'strip' : undefined} src={done.url} alt="Your photobooth photo" />
          <p className="small">Saved to your gallery.</p>
          <div className="row">
            <button className="btn" onClick={() => setDone(null)}><Icon n="back" size={18} />Retake</button>
            <button className="btn primary" onClick={() => shareAsSnap(done.c)}><Icon n="snaps" size={18} />Share as snap</button>
            <button className="btn" onClick={() => void sharePhoto(done.c, 'Photobooth photo at Winter Fest')}><Icon n="share" size={18} />Share photo</button>
            <button className="btn" onClick={() => void savePhoto(done.c)}><Icon n="save" size={18} />Download</button>
            <button className="btn" disabled={hung} onClick={hang}><Icon n="gallery" size={18} />{hung ? 'On the wall' : 'Hang on the wall'}</button>
          </div>
          <button className="btn ghost" onClick={() => set({ phone: null })}>Done</button>
        </div>
      </div>
    )
  }
  return (
    <div className="cam booth">
      <div className={`cam-body ${print}`}>
        <div className="glass" ref={glass}>
          <canvas ref={over} className="frame-over" aria-hidden="true" />
          {blink && <div className="blink" />}
          {count > 0 && <b key={`${took}-${count}`} className="count">{count}</b>}
          {took > 0 && <span className="strip-n">Photo {took} of {STRIP_SHOTS}</span>}
          <button className="cam-btn tl" aria-label="Leave the photobooth" onClick={() => set({ phone: null })}><Icon n="close" /></button>
          <span className="cam-mode">Official photo</span>
        </div>
      </div>
      <div className="booth-bar">
        <div className="chips" role="radiogroup" aria-label="Frame">
          {FRAMES.map((f) => <button key={f.id} role="radio" aria-checked={frame === f.id} onClick={() => setFrame(f.id)}>{f.name}</button>)}
        </div>
        <div className="booth-row">
          <div className="seg" role="radiogroup" aria-label="Print">
            <button role="radio" aria-checked={print === 'polaroid'} onClick={() => setPrint('polaroid')}>Polaroid</button>
            <button role="radio" aria-checked={print === 'portrait'} onClick={() => setPrint('portrait')}>Portrait</button>
            <button role="radio" aria-checked={print === 'strip'} onClick={() => setPrint('strip')}>Strip</button>
          </div>
          <button className="shutter" aria-label="Start the countdown" disabled={count > 0 || took > 0} onClick={shoot} />
          <button className="cam-btn" aria-label="Open the gallery" onClick={() => set({ phone: 'gallery' })}><Icon n="gallery" /></button>
        </div>
        <p className="small">{print === 'strip' ? `A strip takes ${STRIP_SHOTS} photos in a row. Change your pose between them.` : 'Friends on the platform are in the shot too. Walk to frame yourselves.'}</p>
      </div>
    </div>
  )
}
