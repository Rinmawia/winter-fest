import { CAPTION_MAX, SNAP_TTL_MS, type SnapMeta } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { toggleLight } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
import { saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { savePhoto, shrink, watermark } from '../lib/photo.ts'
import { cam, capture } from '../lib/runtime.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon } from './Icon.tsx'

export const ago = (ts: number) => {
  const m = Math.floor((Date.now() - ts) / 60000)
  return m < 1 ? 'Just now' : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`
}
const left = (ts: number) => {
  const h = Math.max(0, (ts + SNAP_TTL_MS - Date.now()) / 3_600_000)
  return h >= 1 ? `${Math.floor(h)}h left` : `${Math.ceil(h * 60)}m left`
}
const people = (n: number) => (n === 1 ? '1 view' : `${n} views`)

/** A run of snaps played one after the other, like a story. */
function Viewer({ list, onClose }: { list: SnapMeta[]; onClose: () => void }) {
  const [i, setI] = useState(0)
  const snap = list[Math.min(i, list.length - 1)]
  const img = useStore((s) => s.snapImgs[snap.id])
  const live = useStore((s) => s.snaps.find((x) => x.id === snap.id)) ?? snap
  const sender = useStore((s) => Object.values(s.players).find((p) => p.name === snap.from && p.id !== s.myId))
  useEffect(() => {
    const { snapImgs, seenSnaps: seen } = get()
    if (!(snap.id in snapImgs)) send({ t: 'snapGet', id: snap.id })
    if (seen.includes(snap.id)) return
    const seenSnaps = [...seen, snap.id].slice(-200)
    set({ seenSnaps })
    saveLocal('seen', seenSnaps)
  }, [snap.id])
  const next = () => (i + 1 < list.length ? setI(i + 1) : onClose())
  return (
    <div className="story">
      <div className="story-pic">
        {img ? <img key={snap.id} src={img} alt={snap.caption || `Snap from ${snap.from}`} /> : <p className="story-wait">{img === null ? 'This snap is gone.' : 'Opening…'}</p>}
        {snap.caption && <p className="cap">{snap.caption}</p>}
      </div>
      <button className="tap prev" aria-label="Previous snap" onClick={() => setI(Math.max(0, i - 1))} />
      <button className="tap next" aria-label="Next snap" onClick={next} />
      <div className="story-bars">
        {list.map((s, n) => <i key={s.id} className={n < i ? 'done' : n === i && img ? 'now' : ''}><b onAnimationEnd={n === i ? next : undefined} /></i>)}
      </div>
      <header><Face name={snap.from} size={36} /><p><b>{snap.mine ? 'Your snap' : snap.from}</b><small>{ago(snap.ts)}, {left(snap.ts)}</small></p><button aria-label="Close snap" onClick={onClose}><Icon n="close" /></button></header>
      <footer>
        {live.mine ? <span className="pill"><Icon n="eye" size={18} />{people(live.mine.views)}</span>
          : sender ? <button className="pill" onClick={() => set({ chatTo: sender.id, phone: 'camera' })}><Icon n="camera" size={18} />Snap back</button> : <span />}
        {img && <button className="pill" onClick={() => void savePhoto(img, snap.caption)}><Icon n="save" size={18} />Save</button>}
      </footer>
    </div>
  )
}

export function Snaps() {
  const snaps = useStore((s) => s.snaps)
  const seen = useStore((s) => s.seenSnaps)
  const mine = useStore((s) => s.me!)
  const [open, setOpen] = useState<SnapMeta[] | null>(null)
  if (open) return <Viewer list={open} onClose={() => setOpen(null)} />
  const live = snaps.filter((s) => Date.now() - s.ts < SNAP_TTL_MS)
  const isNew = (s: SnapMeta) => !s.mine && !seen.includes(s.id)
  // Public snaps become one story per person
  const by = new Map<string, SnapMeta[]>()
  for (const s of live) if (s.everyone && !s.mine) by.set(s.from, [...(by.get(s.from) ?? []), s])
  const stories = [...by.values()].reverse().sort((a, b) => Number(b.some(isNew)) - Number(a.some(isNew)))
  const own = live.filter((s) => s.mine && s.everyone)
  const direct = live.filter((s) => !s.everyone).reverse()
  const views = live.reduce((n, s) => n + (s.mine?.views ?? 0), 0)
  return (
    <>
      <header className="snap-bar">
        <button aria-label="Back" onClick={() => set({ phone: 'home' })}><Icon n="back" /></button>
        <h2>Snaps</h2>
        <button aria-label="Open camera" onClick={() => set({ phone: 'camera' })}><Icon n="camera" /></button>
      </header>
      <div className="snaps">
        <div className="me-card"><Face name={mine.name} size={48} /><p><b>{mine.name}</b><small>{live.filter((s) => s.mine).length} sent today, {people(views)}</small></p></div>
        <h3>Stories</h3>
        <ul className="stories">
          <li><button onClick={() => (own.length ? setOpen(own) : set({ phone: 'camera', chatTo: null }))}><span className={own.length ? 'ring seen' : 'ring add'}><Face name={mine.name} size={54} />{!own.length && <em>+</em>}</span>{own.length ? 'Your story' : 'Add story'}</button></li>
          {stories.map((l) => <li key={l[0].from}><button onClick={() => setOpen([...l.filter(isNew), ...l.filter((s) => !isNew(s))])}><span className={l.some(isNew) ? 'ring' : 'ring seen'}><Face name={l[0].from} size={54} /></span>{l[0].from}</button></li>)}
        </ul>
        <h3>Direct snaps</h3>
        <ul className="directs">
          {!direct.length && <li className="empty">Snaps sent only to you show up here. Everything disappears after 24 hours.</li>}
          {direct.map((s) => (
            <li key={s.id}>
              <button onClick={() => setOpen([s])}>
                <Face name={s.mine ? s.mine.to : s.from} size={44} />
                <span><b>{s.mine ? s.mine.to : s.from}</b><small className={isNew(s) ? 'new' : ''}><i className={s.mine ? 'sent' : ''} />{s.mine ? (s.mine.views ? 'Opened' : 'Delivered') : isNew(s) ? 'New snap' : 'Viewed'}, {ago(s.ts)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <button className="snap-cta" onClick={() => set({ phone: 'camera' })}><Icon n="camera" />Take a snap</button>
    </>
  )
}

export function Camera() {
  const [shot, setShot] = useState<{ full: HTMLCanvasElement; img: string } | null>(null)
  const [blink, setBlink] = useState(false)
  const selfie = useStore((s) => s.selfie)
  const light = useStore((s) => s.light)
  const fresh = useStore((s) => s.snaps.filter((x) => !x.mine && !s.seenSnaps.includes(x.id)).length)
  const glass = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const pitch = cam.pitch
    cam.photo = true
    cam.pitch = 0
    return () => {
      if (cam.selfie) cam.yaw += Math.PI
      cam.photo = cam.selfie = false
      cam.pitch = pitch
      set({ selfie: false })
    }
  }, [])
  const flip = () => {
    // Flipping turns the avatar around, so the view you were framing becomes the backdrop
    cam.yaw += Math.PI
    cam.selfie = !selfie
    set({ selfie: !selfie })
  }
  const snap = () => {
    const full = capture.take?.(glass.current!.getBoundingClientRect())
    if (!full) return
    blip('shutter')
    watermark(full)
    setBlink(true)
    setTimeout(() => {
      setBlink(false)
      setShot({ full, img: shrink(full) })
      set({ phone: 'edit' })
    }, 140)
  }
  if (shot) return <Edit {...shot} onBack={() => { setShot(null); set({ phone: 'camera' }) }} />
  return (
    <div className="cam">
      <div className="cam-body">
        <div className="glass" ref={glass}>
          {blink && <div className="blink" />}
          <button className="cam-btn tl" aria-label="Close camera" onClick={() => set({ phone: null })}><Icon n="close" /></button>
          <span className="cam-mode">{selfie ? 'Selfie' : 'Camera'}</span>
          <div className="cam-tools">
            <button className="cam-btn" aria-label={selfie ? 'Back camera' : 'Selfie camera'} onClick={flip}><Icon n="flip" /></button>
            <button className="cam-btn" aria-label={light ? 'Flash off' : 'Flash on'} aria-pressed={light} onClick={toggleLight}><Icon n="bolt" /></button>
          </div>
          <div className="cam-row">
            <button className="cam-btn" aria-label="Open snaps" onClick={() => set({ phone: 'snaps' })}><Icon n="snaps" />{fresh > 0 && <em>{fresh}</em>}</button>
            <button className="shutter" aria-label="Take snap" onClick={snap} />
            <button className="cam-btn" aria-label="Phone home screen" onClick={() => set({ phone: 'home' })}><Icon n="phone" /></button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** The photo before it goes anywhere: caption, save, pick people, send. */
function Edit({ full, img, onBack }: { full: HTMLCanvasElement; img: string; onBack: () => void }) {
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const preset = useRef(get().chatTo).current
  const [caption, setCaption] = useState('')
  const [typing, setTyping] = useState(false)
  const [picking, setPicking] = useState(false)
  const [to, setTo] = useState<string[]>(preset ? [preset] : [])
  const [story, setStory] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => { if (typing) box.current?.focus() }, [typing])
  const others = Object.values(players).filter((p) => p.id !== myId)
  const chosen = to.filter((id) => players[id])
  const post = (target: 'all' | string[]) => {
    send({ t: 'snap', img, caption, to: target })
    blip('good')
  }
  const go = () => {
    if (story) post('all')
    if (chosen.length) post(chosen)
    else toast('Added to your story')
    set({ phone: 'snaps', chatTo: null })
  }
  return (
    <div className="cam edit" role="dialog" aria-label="Snap preview">
      <div className="cam-body">
        <div className="glass">
          <img src={img} alt="Your snap" onClick={() => setTyping(true)} />
          <button className="cam-btn tl" aria-label="Discard snap" onClick={onBack}><Icon n="close" /></button>
          <div className="cam-tools">
            <button className="cam-btn" aria-label="Add a caption" onClick={() => setTyping(true)}><Icon n="text" /></button>
            <button className="cam-btn" aria-label="Download photo" onClick={() => void savePhoto(full, caption)}><Icon n="save" /></button>
          </div>
          {(typing || caption) && (
            <input ref={box} className="cap" aria-label="Caption" value={caption} maxLength={CAPTION_MAX} placeholder="Add a caption" enterKeyHint="done"
              onChange={(e) => setCaption(e.target.value)} onBlur={() => setTyping(false)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          )}
          {!picking && (
            <div className="cam-row">
              <button className="pill" onClick={() => { post('all'); toast('Added to your story'); set({ phone: 'snaps', chatTo: null }) }}><Icon n="snaps" size={18} />Your story</button>
              <button className="pill go" onClick={() => setPicking(true)}>Send to<Icon n="send" size={18} /></button>
            </div>
          )}
          {picking && (
            <section className="send-to" aria-label="Send to">
              <header><button aria-label="Back to photo" onClick={() => setPicking(false)}><Icon n="back" /></button><h2>Send to</h2></header>
              <ul>
                <li><button aria-pressed={story} onClick={() => setStory(!story)}><span className="ring"><Icon n="snaps" /></span><span><b>Your story</b><small>Everyone at the fest</small></span><i /></button></li>
                {others.map((p) => <li key={p.id}><button aria-pressed={to.includes(p.id)} onClick={() => setTo((t) => (t.includes(p.id) ? t.filter((x) => x !== p.id) : [...t, p.id]))}><Face name={p.name} look={p.look} size={40} /><span><b>{p.name}</b><small>Only they can open it</small></span><i /></button></li>)}
              </ul>
              <button className="pill go wide" disabled={!story && !chosen.length} onClick={go}>Send<Icon n="send" size={18} /></button>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
