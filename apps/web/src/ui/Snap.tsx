import { REELS, CAPTION_MAX, ITEM_PRICE, POSES, PRO_CAMERA, REPLY_MAX, SNAP_TTL_MS, type SnapMeta, type SnapReply } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import type React from 'react'
import { askKiss, strikePose, toggleLight } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
import { addShot, keepShot } from '../lib/gallery.ts'
import { saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { findMe, reelKite } from '../lib/kite.ts'
import { cameraClosed, forChat, fromCamera, openDmWith } from '../lib/dm.ts'
import { autoFocus, portrait } from '../lib/portrait.ts'
import { canvasOf, photoFile, savePhoto, sharePhoto, shrink, shrinkAny, signPhoto } from '../lib/photo.ts'
import { LENS, longest, setLens } from '../lib/lens.ts'
import { cam, capture, me } from '../lib/runtime.ts'
import { get, isContact, named, newSnap, set, toast, useStore } from '../lib/store.ts'
import { myTag, openPage, openProfile, useFeed } from '../lib/feed.ts'
import { Face } from './Face.tsx'
import { Compose, FeedPages, FeedTab } from './Feed.tsx'
import { Icon } from './Icon.tsx'
import { usePeople } from './people.tsx'
import { DmTo, type SendAs, SendTray, ShareTray } from './PhotoTrays.tsx'

export const ago = (ts: number) => {
  const m = Math.floor((Date.now() - ts) / 60000)
  return m < 1 ? 'Just now' : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`
}
const left = (ts: number) => {
  const h = Math.max(0, (ts + SNAP_TTL_MS - Date.now()) / 3_600_000)
  return h >= 1 ? `${Math.floor(h)}h left` : `${Math.ceil(h * 60)}m left`
}
/** Sent to you directly: it opens once, then it is gone for you. */
const once = (s: SnapMeta) => !s.everyone && !s.mine
/** Your own snap goes for everyone. */
function deleteSnap(s: SnapMeta) {
  if (!s.mine) return
  send({ t: 'unsnap', id: s.id })
  set((st) => ({ snaps: st.snaps.filter((x) => x.id !== s.id) }))
  toast('Snap deleted for everyone')
}
const people = (n: number) => (n === 1 ? '1 view' : `${n} views`)
const hearts = (n: number) => (n === 1 ? '1 heart' : `${n} hearts`)
const answers = (n: number) => (n === 1 ? '1 reply' : `${n} replies`)
interface Queued { full: HTMLCanvasElement; img: string; from: 'booth' | 'gallery'; as?: SendAs }
let queued: Queued | null = null
/** Wider for its height than this, a photo is shown whole instead of filling the upright picture. */
const WIDE = 0.8

/** Opens the page a photo is sent from with one from the photobooth, or from the gallery, there to go out as a snap, in a private chat or as a post. */
export async function sendPhoto(source: HTMLCanvasElement | Blob | string, from: Queued['from'], as?: Queued['as']) {
  let full: HTMLCanvasElement
  try {
    full = source instanceof HTMLCanvasElement ? source : await canvasOf(source)
  } catch {
    toast('That photo could not be opened.')
    return
  }
  queued = { full, img: shrinkAny(full, 540), from, as }
  set({ phone: 'camera', chatTo: null })
}

/**
 * Stories played back to back, like Instagram or WhatsApp: one bar per snap of the
 * person on screen, then straight on to the next person until X is tapped.
 * Tap right/left to skip, hold to pause, swipe sideways to change person, swipe down to close.
 */
function Viewer({ runs, start = 0, onClose }: { runs: SnapMeta[][]; start?: number; onClose: () => void }) {
  const [p, setP] = useState(start)
  const [i, setI] = useState(0)
  const [dir, setDir] = useState<'next' | 'prev'>('next')
  const all = runs[p] ?? []
  // Deleted snaps drop out of the run
  const ids = useStore((s) => s.snaps.map((x) => x.id).join())
  const list = all.filter((x) => ids.split(',').includes(String(x.id)))
  const toPerson = (to: number, d: 'next' | 'prev' = to > p ? 'next' : 'prev') => {
    if (to < 0 || to >= runs.length) return onClose()
    setDir(d)
    setP(to)
    setI(0)
  }
  // One that had its only look cannot be gone back to
  const back = (to: number) => { if (list[to] && !once(list[to])) setI(to) }
  const nextPerson = () => toPerson(p + 1)
  const prevPerson = () => (p > 0 ? toPerson(p - 1) : back(0))
  // A person whose snaps all expired or got deleted is skipped
  useEffect(() => { if (!list.length) nextPerson() }, [list.length, p])
  const snap = list[Math.min(i, list.length - 1)] ?? all[0] ?? runs.flat()[0]
  const img = useStore((s) => s.snapImgs[snap.id])
  const live = useStore((s) => s.snaps.find((x) => x.id === snap.id)) ?? snap
  const sender = useStore((s) => { const p = snap.mine ? undefined : named(snap.from); return p?.id === s.myId ? undefined : p })
  const fresh = useStore((s) => s.freshReplies.includes(snap.id))
  const [typing, setTyping] = useState(false)
  const [reading, setReading] = useState(false)
  const [who, setWho] = useState(false)
  const [text, setText] = useState('')
  const [hold, setHold] = useState(false)
  const [drag, setDrag] = useState(0)
  const touch = useRef<{ x: number; y: number; hold: boolean; timer: number } | null>(null)
  useEffect(() => {
    const { snapImgs, seenSnaps: seen } = get()
    if (!(snap.id in snapImgs)) send({ t: 'snapGet', id: snap.id })
    // Fetch the next picture early so the run doesn't stall between snaps or people. Not one that opens once: asking is the look
    const after = list[i + 1] ?? runs[p + 1]?.[0]
    if (after && !once(after) && !(after.id in snapImgs)) send({ t: 'snapGet', id: after.id })
    if (seen.includes(snap.id)) return
    const seenSnaps = [...seen, snap.id].slice(-200)
    set({ seenSnaps })
    saveLocal('seen', seenSnaps)
  }, [snap.id])
  // Its only look ends when you move on. One that never arrived stays closed
  useEffect(() => () => {
    if (!once(snap) || get().snapImgs[snap.id] === undefined) return
    set((s) => {
      const { [snap.id]: _, ...snapImgs } = s.snapImgs
      return { snapImgs, snaps: s.snaps.map((x) => (x.id === snap.id ? { ...x, opened: true } : x)) }
    })
  }, [snap.id])
  const next = () => (i + 1 < list.length ? setI(i + 1) : nextPerson())
  const prev = () => (i > 0 ? back(i - 1) : prevPerson())
  // Keys on desktop: arrows skip, Escape closes
  const keys = useRef({ next, prev, onClose })
  keys.current = { next, prev, onClose }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight') keys.current.next()
      else if (e.key === 'ArrowLeft') keys.current.prev()
      else if (e.key === 'Escape') keys.current.onClose()
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [])
  const down = (e: React.PointerEvent) => {
    const timer = window.setTimeout(() => { if (touch.current) { touch.current.hold = true; setHold(true) } }, 220)
    touch.current = { x: e.clientX, y: e.clientY, hold: false, timer }
  }
  const move = (e: React.PointerEvent) => {
    const t = touch.current
    if (!t) return
    const dy = e.clientY - t.y
    if (dy > 12 && dy > Math.abs(e.clientX - t.x)) { setDrag(dy); if (!t.hold) { t.hold = true; setHold(true) } }
  }
  const lift = (e: React.PointerEvent | null, tap?: () => void) => {
    const t = touch.current
    touch.current = null
    setHold(false)
    setDrag(0)
    if (!t) return
    clearTimeout(t.timer)
    if (!e) return
    const dx = e.clientX - t.x
    const dy = e.clientY - t.y
    if (dy > 90 && dy > Math.abs(dx)) return onClose()
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? nextPerson() : prevPerson()
    if (!t.hold && tap) tap()
  }
  const zone = (tap: () => void) => ({
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: (e: React.PointerEvent) => lift(e, tap),
    onPointerCancel: () => lift(null),
    // Keyboard and screen readers still click
    onClick: (e: React.MouseEvent) => { if (e.detail === 0) tap() },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  })
  const saving = useStore((s) => !!s.saving)
  const paused = saving || typing || text || reading || who || hold
  return (
    <div className={`story${paused ? ' paused' : ''}${hold ? ' holding' : ''}`} style={drag ? { transform: `translateY(${drag}px) scale(${Math.max(0.86, 1 - drag / 1400)})`, borderRadius: 18 } : undefined}>
      <div className={`story-pic in-${dir}`} key={p}>
        {img ? <img key={snap.id} src={img} onLoad={(e) => { const i = e.currentTarget; i.classList.toggle('wide', i.naturalWidth / i.naturalHeight > WIDE) }} alt={snap.caption || `Snap from ${snap.from}`} /> : <p className="story-wait">{img !== null ? 'Opening…' : once(snap) ? 'You have already opened this snap.' : 'This snap is gone.'}</p>}
        {snap.caption && <p className="cap">{snap.caption}</p>}
      </div>
      <button className="tap prev" aria-label="Previous snap" {...zone(prev)} />
      <button className="tap next" aria-label="Next snap" {...zone(next)} />
      <div className="story-bars" key={`bars${p}`}>
        {list.map((s, n) => <i key={s.id} className={n < i || (n === i && once(s)) ? 'done' : n === i && img ? 'now' : ''}><b onAnimationEnd={n === i ? next : undefined} /></i>)}
      </div>
      <header><Face name={snap.from} size={36} /><p><b>{snap.mine ? 'Your snap' : snap.from}</b><small>{ago(snap.ts)}, {left(snap.ts)}</small></p>{runs.length > 1 && <span className="story-count" aria-label={`Story ${p + 1} of ${runs.length}`}>{p + 1}/{runs.length}</span>}<button aria-label="Close snap" onClick={onClose}><Icon n="close" /></button></header>
      {once(snap) && img && !hold && <p className="story-once">You can view this once. Tap to close it.</p>}
      <footer>
        {live.mine ? (
          <>
            <button className="pill" aria-label={`${people(live.mine.views)}, ${hearts(live.likes ?? 0)}. See who`} onClick={() => { set({ snapWho: null }); send({ t: 'snapWho', id: snap.id }); setWho(true) }}>
              <Icon n="eye" size={18} />{live.mine.views}{(live.likes ?? 0) > 0 && <><Icon n="heart" size={17} />{live.likes}</>}
            </button>
            {live.mine.replies.length > 0 && <button className={fresh ? 'pill go' : 'pill'} onClick={() => { setReading(true); set((s) => ({ freshReplies: s.freshReplies.filter((id) => id !== snap.id) })) }}><Icon n="chat" size={18} />{answers(live.mine.replies.length)}</button>}
          </>
        ) : img && (
          <form className="reply" onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return
            send({ t: 'snapReply', id: snap.id, text })
            setText('')
            ;(document.activeElement as HTMLElement)?.blur()
          }}>
            <input value={text} maxLength={REPLY_MAX} autoComplete="off" enterKeyHint="send" placeholder={`Reply to ${snap.from}`} aria-label={`Reply to ${snap.from}`} onChange={(e) => setText(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
            {(typing || text) && <button aria-label="Send reply"><Icon n="send" size={18} /></button>}
          </form>
        )}
        {!typing && !text && !live.mine && img && <button className={live.liked ? 'pill tool liked' : 'pill tool'} aria-label={live.liked ? 'Take back your heart' : 'Heart this snap'} aria-pressed={!!live.liked} title={live.liked ? 'Hearted' : 'Heart'} onClick={() => { send({ t: 'snapLike', id: snap.id, on: !live.liked }); set((s) => ({ snaps: s.snaps.map((x) => (x.id === snap.id ? { ...x, liked: !live.liked, likes: Math.max(0, (x.likes ?? 0) + (live.liked ? -1 : 1)) } : x)) })); if (!live.liked) blip('ping') }}><Icon n="heart" size={20} /></button>}
        {!typing && !text && sender && <button className="pill tool" aria-label="Snap back" title="Snap back" onClick={() => set({ chatTo: sender.id, phone: 'camera' })}><Icon n="camera" size={20} /></button>}
        {!typing && !text && snap.mine && <button className="pill tool" aria-label="Delete snap for everyone" title="Delete for everyone" onClick={() => deleteSnap(snap)}><Icon n="trash" size={20} /></button>}
        {!typing && !text && img && !once(snap) && <button className="pill tool" aria-label="Share snap photo" title="Share photo" onClick={() => void sharePhoto(img, snap.caption || `Snap from ${snap.from}`)}><Icon n="share" size={20} /></button>}
        {!typing && !text && img && !once(snap) && <button className="pill tool" aria-label="Save photo" title="Save photo" onClick={() => void savePhoto(img, snap.caption)}><Icon n="save" size={20} /></button>}
      </footer>
      {reading && live.mine && <Replies list={live.mine.replies} onClose={() => setReading(false)} />}
      {who && live.mine && <Who id={snap.id} onClose={() => setWho(false)} />}
    </div>
  )
}

/** Who opened your snap, and who gave it a heart. */
function Who({ id, onClose }: { id: number; onClose: () => void }) {
  const who = useStore((s) => (s.snapWho?.id === id ? s.snapWho : null))
  const players = useStore((s) => s.players)
  const liked = new Set(who?.likes)
  // Hearts first, then everyone else who opened it
  const names = who ? [...who.likes, ...who.views.filter((n) => !liked.has(n))] : []
  return (
    <section className="send-to replies who" aria-label="Who saw your snap">
      <header><button aria-label="Back to your snap" onClick={onClose}><Icon n="back" /></button><h2>{who ? `${people(who.views.length)} · ${hearts(who.likes.length)}` : 'Loading…'}</h2></header>
      {who && !names.length && <p className="hint">Nobody has opened it yet.</p>}
      <ul>{names.map((name, i) => {
        const p = named(name)
        return (
          <li key={`${name}-${i}`}>
            <Face name={name} size={40} />
            <p><b>{name}</b><small>{liked.has(name) ? 'Hearted it' : 'Viewed'}</small></p>
            {liked.has(name) ? <i className="who-heart"><Icon n="heart" size={20} /></i> : <i className="who-eye"><Icon n="eye" size={18} /></i>}
            {p && players[p.id] && p.id !== get().myId && <button className="pill" onClick={() => openDmWith(p.id)}>Message</button>}
          </li>
        )
      })}</ul>
    </section>
  )
}

function Replies({ list, onClose }: { list: SnapReply[]; onClose: () => void }) {
  const players = useStore((s) => s.players)
  return (
    <section className="send-to replies" aria-label="Replies">
      <header><button aria-label="Back to your snap" onClick={onClose}><Icon n="back" /></button><h2>{answers(list.length)}</h2></header>
      <ul>{[...list].reverse().map((r) => (
        <li key={r.id}>
          <Face name={r.from} size={40} />
          <p><b>{r.from}</b><small>{ago(r.ts)}</small><span>{r.text}</span></p>
          {r.pid && players[r.pid] && <button className="pill" onClick={() => openDmWith(r.pid)}>Message</button>}
        </li>
      ))}</ul>
    </section>
  )
}

/** The Snap app: snaps that are gone in a day, and the feed, where posts stay. */
export function Snaps() {
  const tab = useFeed((s) => s.tab)
  const unread = useFeed((s) => s.unread)
  const fresh = useStore((s) => s.freshReplies.length + s.snaps.filter((x) => newSnap(x, s.seenSnaps)).length)
  const [open, setOpen] = useState<{ runs: SnapMeta[][]; start: number } | null>(null)
  // The next visit starts at the tabs again
  useEffect(() => () => useFeed.setState({ stack: [] }), [])
  if (open) return <Viewer runs={open.runs} start={open.start} onClose={() => setOpen(null)} />
  return (
    <div className="snap-app">
      <header className="snap-bar">
        <button aria-label="Back" onClick={() => set({ phone: 'home' })}><Icon n="back" /></button>
        <div className="seg snap-tabs" role="tablist" aria-label="Snap app">
          <button role="tab" aria-selected={tab === 'snaps'} aria-pressed={tab === 'snaps'} onClick={() => useFeed.setState({ tab: 'snaps' })}>Snaps{fresh > 0 && <em>{fresh}</em>}</button>
          <button role="tab" aria-selected={tab === 'feed'} aria-pressed={tab === 'feed'} onClick={() => useFeed.setState({ tab: 'feed' })}>Feed</button>
        </div>
        <button aria-label="My profile" onClick={() => openProfile(myTag())}><Icon n="user" /></button>
        <button className="snap-bell" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} onClick={() => openPage({ k: 'news' })}><Icon n="bell" />{unread > 0 && <em>{unread > 99 ? '99+' : unread}</em>}</button>
      </header>
      {tab === 'feed' ? <FeedTab /> : <Stories setOpen={setOpen} />}
      {tab === 'snaps' && <button className="snap-cta" onClick={() => set({ phone: 'camera', chatTo: null })}><Icon n="camera" />Take a snap</button>}
      <FeedPages />
    </div>
  )
}

function Stories({ setOpen }: { setOpen: (o: { runs: SnapMeta[][]; start: number }) => void }) {
  const snaps = useStore((s) => s.snaps)
  const seen = useStore((s) => s.seenSnaps)
  const freshReplies = useStore((s) => s.freshReplies)
  const contacts = useStore((s) => s.contacts)
  const mine = useStore((s) => s.me!)
  const live = snaps.filter((s) => Date.now() - s.ts < SNAP_TTL_MS)
  const isNew = (s: SnapMeta) => newSnap(s, seen)
  // Public snaps become one story per person
  const by = new Map<string, SnapMeta[]>()
  for (const s of live) if (s.everyone && !s.mine) by.set(s.from, [...(by.get(s.from) ?? []), s])
  const stories = [...by.values()].reverse().sort((a, b) => Number(b.some(isNew)) - Number(a.some(isNew)))
  // Contacts' stories get the first row, everyone else's the public row
  const friend = (name: string) => contacts.some((c) => c.name === name) || isContact({ contacts }, named(name)?.tag)
  const friends = stories.filter((l) => friend(l[0].from))
  const others = stories.filter((l) => !friend(l[0].from))
  const own = live.filter((s) => s.mine && s.everyone)
  // One thread per person: everything you sent each other, oldest first, newest thread on top
  const threads = new Map<string, SnapMeta[]>()
  for (const s of live) {
    if (s.everyone) continue
    for (const who of s.mine ? s.mine.to.split(', ').filter(Boolean) : [s.from]) threads.set(who, [...(threads.get(who) ?? []), s])
  }
  const direct = [...threads.entries()].sort((a, b) => b[1][b[1].length - 1].ts - a[1][a[1].length - 1].ts)
  // Opening one story keeps playing everyone after it (contacts, then public) until X
  const order = (l: SnapMeta[]) => [...l.filter(isNew), ...l.filter((s) => !isNew(s))]
  const lineup = [...friends, ...others]
  const story = (l: SnapMeta[]) => <li key={l[0].from}><button onClick={() => setOpen({ runs: lineup.map(order), start: lineup.indexOf(l) })}><span className={l.some(isNew) ? 'ring' : 'ring seen'}><Face name={l[0].from} size={54} /></span>{l[0].from}</button></li>
  // New ones from them first, else what you sent
  const openDirect = (l: SnapMeta[]) => {
    const fresh = l.filter(isNew)
    const run = fresh.length ? fresh : l.filter((s) => s.mine)
    if (run.length) setOpen({ runs: [run], start: 0 })
    else toast('You have already opened this. Direct snaps can be viewed once.')
  }
  const answered = own.some((s) => freshReplies.includes(s.id))
  const views = live.reduce((n, s) => n + (s.mine?.views ?? 0), 0)
  return (
      <div className="snaps">
        <button className="me-card" aria-label="My profile" onClick={() => openProfile(myTag())}><Face name={mine.name} size={48} /><p><b>{mine.name}</b><small>{live.filter((s) => s.mine).length} sent today, {people(views)}</small></p></button>
        <h3>Contacts</h3>
        <ul className="stories">
          <li><button onClick={() => (own.length ? setOpen({ runs: [[...own.filter((s) => freshReplies.includes(s.id)), ...own.filter((s) => !freshReplies.includes(s.id))]], start: 0 }) : set({ phone: 'camera', chatTo: null }))}><span className={answered ? 'ring' : own.length ? 'ring seen' : 'ring add'}><Face name={mine.name} size={54} />{!own.length && <em>+</em>}</span>{answered ? 'New reply' : own.length ? 'Your story' : 'Add story'}</button></li>
          {friends.map(story)}
        </ul>
        <h3>Public snaps</h3>
        <ul className="stories">
          {!others.length && <li className="empty">Stories from everyone else at the fest show up here.</li>}
          {others.map(story)}
        </ul>
        <h3>Direct snaps</h3>
        <ul className="directs">
          {!direct.length && <li className="empty">Snaps sent only to you show up here. You can view each one once, within 24 hours.</li>}
          {direct.map(([who, l]) => {
            const last = l[l.length - 1]
            const unseen = l.some(isNew)
            const replied = l.some((x) => freshReplies.includes(x.id))
            return (
              <li key={who}>
                <button onClick={() => openDirect(l)}>
                  <Face name={who} size={44} />
                  <span><b>{who}</b><small className={unseen || replied ? 'new' : ''}><i className={last.mine ? 'sent' : ''} />{unseen ? (l.filter(isNew).length > 1 ? `${l.filter(isNew).length} new snaps` : 'New snap') : last.mine ? (replied ? 'New reply' : last.mine.views ? 'Opened' : 'Delivered') : 'You opened it'}, {ago(last.ts)}{l.length > 1 ? ` · ${l.length} snaps` : ''}</small></span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
  )
}

/** What a phone's main camera is called at 1x. */
const WIDE_MM = 26
/** One tap each, with the telephoto lens. */
const STOPS = [1, 2, 5, LENS.tele]
const stepAt = (k: number) => (k < 2 ? 0.2 : k < 5 ? 0.5 : 1)

export function Camera() {
  const [shot, setShot] = useState<Pick<Queued, 'full' | 'img'> & Partial<Queued> | null>(null)
  const [blink, setBlink] = useState(false)
  const selfie = useStore((s) => s.selfie)
  const light = useStore((s) => s.light)
  const snapNews = useStore((s) => s.freshReplies.length + s.snaps.filter((x) => newSnap(x, s.seenSnaps)).length)
  const fresh = useFeed((s) => s.unread) + snapNews
  const glass = useRef<HTMLDivElement>(null)
  /** Opened from a private chat: the photo goes there. */
  const chat = useRef(forChat()).current
  /** Looking down from your kite. */
  const kite = useRef(get().kiteCam).current
  useEffect(() => {
    const pitch = cam.pitch
    cam.photo = true
    cam.lens = 1
    cam.pitch = 0
    // From the kite: CameraRig points it at you, and you look up at it
    if (kite) {
      const yaw = cam.yaw
      cam.kite = true
      findMe()
      me.ry = Math.PI / 2
      return () => {
        cam.photo = cam.kite = false
        cam.lens = 1
        cam.yaw = yaw
        cam.pitch = pitch
        set({ kiteCam: false })
        strikePose(null)
      }
    }
    // Opens as a selfie with whatever you were looking at behind you. A professional camera points ahead
    const ahead = get().hold === PRO_CAMERA
    if (!ahead) cam.yaw += Math.PI
    me.ry = cam.yaw + Math.PI
    cam.selfie = !ahead
    set({ selfie: !ahead })
    return () => {
      if (cam.selfie) cam.yaw += Math.PI
      cam.photo = cam.selfie = false
      cam.lens = 1
      cam.pitch = pitch
      set({ selfie: false })
      strikePose(null)
      cameraClosed()
    }
  }, [])
  useEffect(() => {
    if (!queued) return
    setShot(queued)
    queued = null
  }, [])
  // It came down or flew away: nothing to look from. A photo you just took stays
  const up = useStore((s) => s.kite)
  useEffect(() => { if (kite && !up && !shot) set({ phone: null }) }, [up, shot])
  const reel = useStore((s) => s.reel)
  const pose = useStore((s) => s.pose)
  const partner = useStore((s) => s.links.some((l) => l.kind === 'hands' && (l.leader === s.myId || l.follower === s.myId)))
  const flip = () => {
    // Flipping turns the avatar around, so the view you were framing becomes the backdrop
    cam.yaw += Math.PI
    if (!selfie) me.ry = cam.yaw + Math.PI
    cam.selfie = !selfie
    set({ selfie: !selfie })
    strikePose(null)
    autoFocus()
    setRing(null)
  }
  const [lens, setLabel] = useState(1)
  const pro = useStore((s) => s.owned.includes(PRO_CAMERA))
  const end = kite ? LENS.kite : pro && !selfie ? LENS.tele : LENS.max
  // Nothing stays zoomed further than it can go: back to a selfie, or the camera was given away
  useEffect(() => { if (cam.lens > longest()) setLabel(setLens(1)) }, [end])
  const [mm, setMm] = useState(WIDE_MM)
  const zoomTo = (k: number) => setLabel(setLens(Math.round(k * 10) / 10))
  const further = () => {
    if (lens < end) return zoomTo(lens + stepAt(lens))
    toast(`The professional camera zooms to ${LENS.tele}x. It is in the Store for ${ITEM_PRICE[PRO_CAMERA]} coins.`)
  }
  const stop = STOPS.findLast((k) => lens >= k) ?? 1
  // The wheel and a pinch zoom the world's camera too; keep the label in step with them
  useEffect(() => {
    const t = setInterval(() => { setLabel(cam.lens); setMm(Math.round(WIDE_MM * cam.focal)) }, 200)
    const el = glass.current
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomTo(cam.lens * Math.exp(-e.deltaY * 0.001)) }
    el?.addEventListener('wheel', wheel, { passive: false })
    return () => { clearInterval(t); el?.removeEventListener('wheel', wheel) }
  }, [])
  const [soft, setSoft] = useState(false)
  const [depth, setDepth] = useState(portrait.depth)
  /** Where the focus square shows, in percent of the picture. A new `n` plays it again. */
  const [ring, setRing] = useState<{ x: number; y: number; n: number } | null>(null)
  const softNow = soft && !shot
  useEffect(() => {
    if (!softNow) return
    const box = () => glass.current?.getBoundingClientRect()
    /** The whole picture of the world, which the camera's window shows a part of. */
    const page = () => document.querySelector('.gl-layer')!.getBoundingClientRect()
    const measure = () => {
      const r = box()
      const p = page()
      if (r) portrait.frame = { x0: (r.left - p.left) / p.width, x1: (r.right - p.left) / p.width, y0: 1 - (r.bottom - p.top) / p.height, y1: 1 - (r.top - p.top) / p.height }
    }
    const show = (x: number, y: number) => {
      const f = portrait.frame
      setRing((v) => ({ x: ((x - f.x0) / (f.x1 - f.x0)) * 100, y: ((f.y1 - y) / (f.y1 - f.y0)) * 100, n: (v?.n ?? 0) + 1 }))
    }
    measure()
    autoFocus()
    portrait.on = true
    portrait.tapped = (x, y) => {
      const r = box()
      if (!r || x < r.left || x > r.right || y < r.top || y > r.bottom) return
      const p = page()
      portrait.tap = { x: (x - p.left) / p.width, y: 1 - (y - p.top) / p.height }
      show(portrait.tap.x, portrait.tap.y)
    }
    const t = setInterval(measure, 300)
    // Shows once what it chose by itself
    const first = setTimeout(() => { const s = portrait.spot; if (s) show(s.x, s.y) }, 500)
    return () => {
      clearInterval(t)
      clearTimeout(first)
      portrait.on = false
      portrait.tapped = null
      setRing(null)
    }
  }, [softNow])
  /** One photo per press: a second tap while this one develops does nothing. */
  const busy = useRef(false)
  const snap = () => {
    if (busy.current) return
    busy.current = true
    const full = capture.take?.(glass.current!.getBoundingClientRect())
    if (!full) { busy.current = false; return }
    blip('shutter')
    setBlink(true)
    setTimeout(() => setBlink(false), 140)
    signPhoto(full)
    if (chat) {
      const img = shrinkAny(full)
      void addShot(img, 'snap')
      return fromCamera({ img, ratio: Math.round((full.width / full.height) * 1000) / 1000 })
    }
    const img = shrink(full)
    setShot({ full, img })
    set({ phone: 'edit' })
    busy.current = false
  }
  if (shot) return <Edit {...shot} onBack={() => { setShot(null); set({ phone: shot.from === 'gallery' ? 'gallery' : 'camera' }) }} />
  return (
    <div className={soft ? 'cam soft' : 'cam'}>
      <div className="cam-body">
        <div className="glass" ref={glass}>
          {blink && <div className="blink" />}
          <button className="cam-btn tl" aria-label={chat ? 'Back to the chat' : 'Close camera'} onClick={() => (chat ? fromCamera() : set({ phone: null }))}><Icon n="close" /></button>
          <span className="cam-mode">{chat ? 'Photo for the chat' : kite ? 'From your kite' : soft ? 'Portrait' : selfie ? 'Selfie' : 'Camera'}</span>
          {soft && <span className="cam-hint">Tap to focus</span>}
          {ring && <i key={ring.n} className="cam-focus" style={{ left: `${ring.x}%`, top: `${ring.y}%` }} />}
          <div className="cam-tools">
            {kite ? <button className="cam-btn" aria-label="Look at me again" title="Look at me again" onClick={findMe}><Icon n="user" /></button>
              : <button className="cam-btn" aria-label={selfie ? 'Back camera' : 'Selfie camera'} onClick={flip}><Icon n="flip" /></button>}
            <button className="cam-btn" aria-label={light ? 'Flash off' : 'Flash on'} aria-pressed={light} onClick={toggleLight}><Icon n="bolt" /></button>
            {!kite && <button className="cam-btn" aria-label={soft ? 'Portrait mode off' : 'Portrait mode on'} title="Portrait mode" aria-pressed={soft} onClick={() => setSoft(!soft)}><Icon n="portrait" /></button>}
          </div>
          {kite && (
            <div className="cam-reel" role="group" aria-label="String">
              <button className="cam-pose" disabled={reel === 0} onClick={() => reelKite(-1)}>Reel in</button>
              <button className="cam-pose" disabled={reel === REELS.length - 1} onClick={() => reelKite(1)}>Reel out</button>
            </div>
          )}
          {(selfie || kite) && (
            <div className="cam-poses" role="group" aria-label="Poses">
              {POSES.map((p) => <button key={p.code} className="cam-pose" aria-pressed={pose === p.code} onClick={() => strikePose(p.code)}>{p.name}</button>)}
              {partner && !kite && <button className="cam-pose kiss" onClick={() => askKiss()}>Kiss</button>}
              {partner && !kite && <button className="cam-pose kiss" onClick={() => askKiss('hug')}>Hug</button>}
            </div>
          )}
          {soft && (
            <label className="cam-depth">
              <span>Depth</span>
              <input type="range" min={0} max={100} value={depth} aria-label="Background blur" onChange={(e) => { const v = Number(e.target.value); setDepth(v); portrait.depth = v; saveLocal('depth', v) }} />
              <span>{depth}</span>
            </label>
          )}
          <div className="cam-zoom" role="group" aria-label="Zoom">
            <button className="cam-btn" aria-label="Zoom out" disabled={lens <= LENS.min} onClick={() => zoomTo(lens - stepAt(lens - 0.05))}>−</button>
            {end > LENS.max ? STOPS.filter((k) => k <= end).map((k) => k === stop
              ? <button key={k} className="stop on" aria-pressed="true" aria-label={`Zoom ${k}x`} onClick={() => zoomTo(k)}>{lens.toFixed(1)}x<small>{mm} mm</small></button>
              : <button key={k} className="stop" aria-pressed="false" aria-label={`Zoom ${k}x`} onClick={() => zoomTo(k)}>{k}</button>)
              : <span>{lens.toFixed(1)}x<small>{mm} mm</small></span>}
            <button className="cam-btn" aria-label="Zoom in" disabled={lens >= end && (pro || selfie || kite)} onClick={further}>+</button>
          </div>
          <div className="cam-row">
            <button className="cam-btn" aria-label="Open snaps" style={chat ? { visibility: 'hidden' } : undefined} onClick={() => set({ phone: 'snaps' })}><Icon n="snaps" />{fresh > 0 && <em>{fresh}</em>}</button>
            <button className="shutter" aria-label="Take snap" onClick={snap} />
            <button className="cam-btn" aria-label="Phone home screen" style={chat ? { visibility: 'hidden' } : undefined} onClick={() => set({ phone: 'home' })}><Icon n="phone" /></button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** The photo before it goes anywhere: caption, keep or save it, then a snap to your story or to people, or a post in the feed. */
function Edit({ full, img, from, as, onBack }: { full: HTMLCanvasElement; img: string; from?: Queued['from']; as?: Queued['as']; onBack: () => void }) {
  const players = useStore((s) => s.players)
  const { list, search } = usePeople()
  const preset = useRef(get().chatTo).current
  const [caption, setCaption] = useState('')
  const [typing, setTyping] = useState(false)
  /** The page over the photo: who gets it, or the post. */
  const [page, setPage] = useState<SendAs | null>(as ?? null)
  const [tray, setTray] = useState<'send' | 'share' | null>(null)
  // Chosen in the gallery already, so back goes there
  const back = () => (as ? onBack() : setPage(null))
  /** Photobooth prints are kept by themselves. */
  const [kept, setKept] = useState<boolean | 'soon'>(!!from)
  const keep = async () => {
    if (kept) return
    setKept('soon')
    setKept(await photoFile(full).then((file) => keepShot(img, 'snap', file)))
  }
  const [to, setTo] = useState<string[]>(preset ? [preset] : [])
  const [story, setStory] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => { if (typing) box.current?.focus() }, [typing])
  // People you picked stay on the list while you search for more
  const others = [...new Set([...to.map((id) => players[id]).filter(Boolean), ...list])]
  const chosen = to.filter((id) => players[id])
  /** In-game photos are not scanned (only uploaded pictures are), so a snap goes the moment you press. */
  const sent = useRef(false)
  const post = (target: 'all' | string[]) => {
    send({ t: 'snap', img, caption, to: target })
    blip('good')
  }
  const go = () => {
    if (sent.current) return
    sent.current = true
    if (story) post('all')
    if (chosen.length) post(chosen)
    else toast('Added to your story')
    useFeed.setState({ tab: 'snaps', stack: [] })
    set({ phone: 'snaps', chatTo: null })
  }
  return (
    <div className="cam edit" role="dialog" aria-label="Snap preview">
      <div className="cam-body">
        <div className="glass">
          <img src={img} alt="Your snap" className={full.width / full.height > WIDE ? 'wide' : undefined} onClick={() => setTyping(true)} />
          <button className="cam-btn tl" aria-label="Discard snap" onClick={onBack}><Icon n="close" /></button>
          <div className="cam-tools">
            <button className="cam-btn" aria-label="Add a caption" onClick={() => setTyping(true)}><Icon n="text" /></button>
          </div>
          {(typing || caption) && (
            <input ref={box} className="cap" aria-label="Caption" value={caption} maxLength={CAPTION_MAX} placeholder="Add a caption" enterKeyHint="done"
              onChange={(e) => setCaption(e.target.value)} onBlur={() => setTyping(false)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          )}
          {!page && (
            <div className="cam-row">
              {!from && <button className="pill" title="Save to gallery" disabled={kept === 'soon'} aria-pressed={kept === true} onClick={() => void keep()}><Icon n={kept === true ? 'check' : 'gallery'} size={18} />{kept === true ? 'Saved' : 'Save'}</button>}
              <button className="cam-btn" aria-label="Share or download" title="Share or download" onClick={() => setTray('share')}><Icon n="share" /></button>
              <button className="pill go" onClick={() => (preset ? setPage('snap') : setTray('send'))}><Icon n="send" size={18} />Send</button>
            </div>
          )}
          {tray === 'send' && <SendTray onPick={setPage} onClose={() => setTray(null)} />}
          {tray === 'share' && <ShareTray onShare={() => void sharePhoto(full, caption || 'Photo at Winter Fest')} onDownload={() => void savePhoto(full, caption)} onClose={() => setTray(null)} />}
          {page === 'post' && <Compose full={full} img={img} words={caption} onBack={back} />}
          {page === 'dm' && <DmTo full={full} words={caption} onBack={back} />}
          {page === 'snap' && (
            <section className="send-to" aria-label="Send to">
              <header><button aria-label="Back to photo" onClick={back}><Icon n="back" /></button><h2>Send to</h2></header>
              {search}
              <ul>
                <li><button aria-pressed={story} onClick={() => setStory(!story)}><span className="ring"><Icon n="snaps" /></span><span><b>Your story</b><small>Everyone at the fest</small></span><i /></button></li>
                {others.map((p) => <li key={p.id}><button aria-pressed={to.includes(p.id)} onClick={() => setTo((t) => (t.includes(p.id) ? t.filter((x) => x !== p.id) : [...t, p.id]))}><Face name={p.name} look={p.look} size={40} /><span><b>{p.name}</b><small>Only they can open it, once</small></span><i /></button></li>)}
              </ul>
              <button className="pill go wide" disabled={!story && !chosen.length} onClick={go}>Send<Icon n="send" size={18} /></button>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
