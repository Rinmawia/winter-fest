import { type DmChat, type DmMsg, type DmQuote, DM_MAX, type PlayerInfo, REACTIONS, emojiCount } from '@winter-fest/shared'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Sending, block, forget, lookOf, markRead, noteTyping, older, react, say, sayAgain, tagOf, takeTrip, toCamera, useDm, wantPhoto } from '../lib/dm.ts'
import { toggleContact } from '../lib/fun.ts'
import { useShots } from '../lib/gallery.ts'
import { send } from '../lib/net.ts'
import { savePhoto, sharePhoto, shrinkAny } from '../lib/photo.ts'
import { get, isContact, set, toast, useStore } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon } from './Icon.tsx'
import { usePeople } from './people.tsx'

type Filter = 'all' | 'contacts' | 'unread'
type BarOf = (p: { title: string }) => React.ReactNode
interface Person { tag: string; name: string; look: ReturnType<typeof lookOf>; here: boolean; chat?: DmChat }

const DAY = 86_400_000
const dayOf = (ts: number) => new Date(ts).setHours(0, 0, 0, 0)
const clock = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
function dayName(ts: number) {
  const ago = Math.round((dayOf(Date.now()) - dayOf(ts)) / DAY)
  if (ago < 2) return ago < 1 ? 'Today' : 'Yesterday'
  return new Date(ts).toLocaleDateString([], ago < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' })
}
const when = (ts: number) => (dayOf(ts) === dayOf(Date.now()) ? clock(ts) : dayName(ts))
const gist = (m: { text: string; img?: number | boolean; gone?: boolean }) => (m.gone ? 'Message deleted' : m.text || (m.img ? 'Photo' : ''))

/** Everyone at the fest, by tag. */
function useHere() {
  const players = useStore((s) => s.players)
  return useMemo(() => new Map(Object.values(players).map((p) => [tagOf(p), p])), [players])
}

/** The Messages app: the list of chats, or one of them. */
export function Messages({ Bar }: { Bar: BarOf }) {
  const open = useDm((s) => s.open)
  const want = useStore((s) => s.dmWith)
  useEffect(() => { if (want) { useDm.setState({ open: want }); set({ dmWith: null }) } }, [want])
  useEffect(() => () => useDm.setState({ open: null }), [])
  return open ? <Thread key={open} tag={open} /> : <Chats Bar={Bar} />
}

function Chats({ Bar }: { Bar: BarOf }) {
  const chats = useDm((s) => s.chats)
  const typing = useDm((s) => s.typing)
  const contacts = useStore((s) => s.contacts)
  const here = useHere()
  const { list } = usePeople()
  const [show, setShow] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState<Person | null>(null)
  const unread = chats.filter((c) => c.unread && !c.blocked).length
  const saved = new Set(contacts.map((c) => c.tag))
  const want = q.trim().toLowerCase()
  const fits = (p: Person) => !want || p.name.toLowerCase().includes(want)
  const ofChat = (c: DmChat): Person => { const p = here.get(c.tag); return { tag: c.tag, name: p?.name ?? c.name, look: p?.look ?? lookOf(c.look), here: !!p, chat: c } }
  const all = [...chats].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.last?.id ?? 0) - (a.last?.id ?? 0))
  const talks = all.filter((c) => c.last && (show === 'all' || (show === 'unread' ? c.unread > 0 && !c.blocked : saved.has(c.tag)))).map(ofChat).filter(fits)
  const talked = new Set(chats.filter((c) => c.last || c.blocked).map((c) => c.tag))
  // Below the chats: people to start one with
  const fresh: Person[] = (show === 'contacts'
    ? contacts.filter((c) => !talked.has(c.tag)).map((c) => { const p = here.get(c.tag); return { tag: c.tag, name: p?.name ?? c.name, look: p?.look, here: !!p } }).sort((a, b) => Number(b.here) - Number(a.here) || a.name.localeCompare(b.name))
    : show === 'all' ? (want ? [...here.values()].filter((p) => p.id !== get().myId).slice(0, 200) : list).filter((p) => !talked.has(tagOf(p))).map((p) => ({ tag: tagOf(p), name: p.name, look: p.look, here: true })) : []).filter(fits).slice(0, 40)
  const barred = show === 'all' ? all.filter((c) => c.blocked && !c.last).map(ofChat).filter(fits) : []
  const row = (p: Person) => <ChatRow key={p.tag} p={p} typing={!!typing[p.tag]} onMenu={p.chat?.last ? () => setMenu(p) : undefined} />
  return (
    <>
      <Bar title="Messages" />
      <input className="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search by name" />
      <div className="dm-filters" role="group" aria-label="Show">
        {(['all', 'contacts', 'unread'] as const).map((f) => <button key={f} aria-pressed={show === f} onClick={() => setShow(f)}>{f === 'all' ? 'All' : f === 'contacts' ? 'Contacts' : 'Unread'}{f === 'unread' && unread > 0 && <em>{unread}</em>}</button>)}
      </div>
      <ul className="rows dm-list">
        {talks.map(row)}
        {fresh.length > 0 && <li className="dm-head">{show === 'contacts' ? 'Start a chat' : 'At the fest'}</li>}
        {fresh.map(row)}
        {barred.length > 0 && <li className="dm-head">Blocked</li>}
        {barred.map(row)}
        {!talks.length && !fresh.length && !barred.length && <li className="empty">{want ? 'Nobody with that name.' : show === 'unread' ? 'You have read everything.' : show === 'contacts' ? 'Nobody saved yet. Open a chat and pick Save to contacts, or walk up to someone.' : 'Nobody else is here yet.'}</li>}
      </ul>
      {menu && <ChatMenu p={menu} onClose={() => setMenu(null)} />}
    </>
  )
}

function ChatRow({ p, typing, onMenu }: { p: Person; typing: boolean; onMenu?: () => void }) {
  const { chat } = p
  const last = chat?.last
  const hold = useHold(() => onMenu?.())
  const unread = chat && !chat.blocked ? chat.unread : 0
  return (
    <li className={unread ? 'dm-row new' : 'dm-row'} {...(onMenu && hold.on)}>
      <button onClick={() => { if (!hold.took()) useDm.setState({ open: p.tag }) }}>
        <span className="face-wrap"><Face name={p.name} look={p.look} size={46} />{p.here && <i className="on" title="At the fest" />}</span>
        <span className="txt"><b>{p.name}</b>
          <small>{typing ? <i className="dm-now">typing…</i> : chat?.blocked ? 'Blocked' : last ? <>{last.mine && !last.gone && 'You: '}{!last.gone && last.img && <Icon n="camera" size={13} />}{gist(last)}</> : 'Start a private chat'}</small>
        </span>
        <span className="side">{last && <time>{when(last.ts)}</time>}<span>{chat?.pinned && <Icon n="pin" size={14} />}{unread > 0 && <em>{unread > 99 ? '99+' : unread}</em>}</span></span>
      </button>
      {onMenu && <button className="dm-dots" aria-label={`More for ${p.name}`} onClick={onMenu}><Icon n="more" size={20} /></button>}
    </li>
  )
}

/** Pressing and holding with a finger, or a right click. `took` says if the press that just ended was one. */
function useHold(run: () => void) {
  const s = useRef({ timer: 0, x: 0, y: 0, held: false }).current
  const stop = () => clearTimeout(s.timer)
  useEffect(() => stop, [])
  const fire = () => { s.held = true; stop(); navigator.vibrate?.(12); run() }
  return {
    stop,
    took: () => { const was = s.held; s.held = false; return was },
    on: {
      onPointerDown: (e: React.PointerEvent) => {
        s.held = false
        if (e.pointerType === 'mouse') return
        Object.assign(s, { x: e.clientX, y: e.clientY })
        stop()
        s.timer = window.setTimeout(fire, 420)
      },
      onPointerMove: (e: React.PointerEvent) => { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 9) stop() },
      onPointerUp: stop,
      onPointerCancel: stop,
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (!s.held) { fire(); s.held = false } },
    },
  }
}

/** A sheet from the bottom of the phone's screen. */
export function Tray({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  // The finger that opened it by holding is still down: only a new tap closes it
  const own = useRef(false)
  return (
    <div className="dm-tray" onPointerDown={(e) => { own.current = e.target === e.currentTarget }} onClick={(e) => { if (own.current && e.target === e.currentTarget) onClose() }}>
      <section role="dialog" aria-label={label}>{children}</section>
    </div>
  )
}
/** Asks once more before it does what cannot be undone. */
export function Sure({ children, ask, run }: { children: React.ReactNode; ask: string; run: () => void }) {
  const [sure, setSure] = useState(false)
  return <button className="del" onClick={() => (sure ? run() : setSure(true))}><Icon n="trash" size={20} />{sure ? ask : children}</button>
}

function ChatMenu({ p, onClose, onGone }: { p: Person; onClose: () => void; onGone?: () => void }) {
  const chat = useDm((s) => s.chats.find((c) => c.tag === p.tag))
  const saved = useStore((s) => isContact(s, p.tag))
  const act = (run: () => void) => () => { run(); onClose() }
  const go = (what: 'pin' | 'unpin' | 'delete') => send({ t: 'dmChat', tag: p.tag, do: what })
  const bot = p.tag.startsWith('bot')
  return (
    <Tray label={`Chat with ${p.name}`} onClose={onClose}>
      <h3>{p.name}</h3>
      {chat?.last && <button onClick={act(() => go(chat.pinned ? 'unpin' : 'pin'))}><Icon n="pin" size={20} />{chat.pinned ? 'Unpin chat' : 'Pin chat'}</button>}
      {!bot && <button onClick={act(() => toggleContact(p.tag, !saved, p.name))}><Icon n="contacts" size={20} />{saved ? 'Remove from contacts' : 'Save to contacts'}</button>}
      <button onClick={act(() => block(p.tag, !chat?.blocked, p.name))}><Icon n="shield" size={20} />{chat?.blocked ? 'Unblock' : 'Block'}</button>
      {chat?.last && <Sure ask={`Delete for you? ${p.name} keeps their copy`} run={act(() => { go('delete'); onGone?.() })}>Delete chat</Sure>}
    </Tray>
  )
}

const NONE: DmMsg[] = []
function Thread({ tag }: { tag: string }) {
  const chat = useDm((s) => s.chats.find((c) => c.tag === tag))
  const thread = useDm((s) => s.threads[tag])
  const typing = useDm((s) => !!s.typing[tag])
  const sendingAll = useDm((s) => s.sending)
  const online = useStore((s) => s.conn === 'online')
  const player: PlayerInfo | undefined = useStore((s) => Object.values(s.players).find((p) => tagOf(p) === tag))
  const contact = useStore((s) => s.contacts.find((c) => c.tag === tag))
  const [menu, setMenu] = useState(false)
  const [picked, setPicked] = useState<DmMsg | null>(null)
  // Back from the camera, with what was being answered before
  const [back] = useState(() => takeTrip(tag))
  const [reply, setReply] = useState<DmQuote | null>(back?.reply ?? null)
  const [view, setView] = useState<string | null>(null)
  const [below, setBelow] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const stick = useRef(true)
  const keep = useRef<number | null>(null)
  const name = player?.name ?? chat?.name ?? contact?.name ?? 'Player'
  const look = player?.look ?? lookOf(chat?.look)
  const msgs = thread?.msgs ?? NONE
  const sending = useMemo(() => sendingAll.filter((m) => m.tag === tag), [sendingAll, tag])
  const latest = msgs.at(-1)

  const loaded = !!thread
  useEffect(() => { if (online && !loaded) send({ t: 'dmGet', tag }) }, [online, loaded, tag])
  useEffect(() => { markRead(tag) }, [tag, chat?.unread])
  const toEnd = () => { const l = list.current; if (l) l.scrollTop = l.scrollHeight; stick.current = true; setBelow(false) }
  // Older messages came in on top: stay with the one you were reading. Otherwise follow the newest
  useLayoutEffect(() => {
    const l = list.current
    if (!l) return
    if (keep.current !== null) { l.scrollTop += l.scrollHeight - keep.current; keep.current = null }
  }, [msgs[0]?.id])
  useLayoutEffect(() => {
    if (stick.current || sending.length) toEnd()
    else if (latest && !latest.mine) setBelow(true)
  }, [latest?.id, sending.length])
  useLayoutEffect(() => { if (stick.current) toEnd() }, [typing])
  // The keyboard, a photo or a reply bar changes how much room there is
  useEffect(() => {
    const l = list.current!
    const o = new ResizeObserver(() => { if (stick.current) l.scrollTop = l.scrollHeight })
    o.observe(l)
    return () => o.disconnect()
  }, [])
  const onScroll = () => {
    const l = list.current!
    stick.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40
    if (stick.current && below) setBelow(false)
    if (l.scrollTop < 80 && thread?.more && keep.current === null) { keep.current = l.scrollHeight; older(tag); setTimeout(() => { keep.current = null }, 5000) }
  }
  const answer = useCallback((m: DmMsg) => { setReply({ id: m.id, mine: m.mine, text: m.text, img: !!m.img }); box.current?.focus() }, [])
  const jump = useCallback((id: number) => {
    const li = list.current?.querySelector(`[data-id="${id}"]`)
    if (!li) return toast('That message is further up.')
    li.scrollIntoView({ block: 'center', behavior: 'smooth' })
    li.classList.remove('flash')
    requestAnimationFrame(() => li.classList.add('flash'))
  }, [])
  const person: Person = { tag, name, look, here: !!player, chat }
  const close = () => useDm.setState({ open: null })
  return (
    <>
      <header className="phone-bar dm-bar">
        <button aria-label="Back to all chats" onClick={close}><Icon n="back" /></button>
        <span className="face-wrap"><Face name={name} look={look} size={36} />{player && <i className="on" />}</span>
        <h2>{name}<small>{typing ? 'typing…' : player ? 'At the fest' : 'Away, will see it later'}</small></h2>
        <button aria-label="More" onClick={() => setMenu(true)}><Icon n="more" /></button>
      </header>
      <div className="dm-body">
        <ul className="dm-thread" ref={list} onScroll={onScroll}>
          {thread && !msgs.length && !sending.length && <li className="dm-day none">Only the two of you can read this. Say hi!</li>}
          {msgs.map((m, i) => {
            const prev = msgs[i - 1]
            const next = msgs[i + 1]
            const day = !prev || dayOf(prev.ts) !== dayOf(m.ts)
            const last = !next || next.mine !== m.mine || next.ts - m.ts > 300_000 || dayOf(next.ts) !== dayOf(m.ts)
            const first = day || prev.mine !== m.mine || m.ts - prev.ts > 300_000
            return <Bubble key={m.id} tag={tag} m={m} name={name} day={day} first={first} last={last} read={m.mine && !!chat && chat.read >= m.id} onPick={setPicked} onReply={answer} onJump={jump} onView={setView} />
          })}
          {sending.map((m) => <Pending key={m.k} m={m} />)}
          {typing && <li className="dm-msg last first"><div className="bub dm-dotty" aria-label={`${name} is typing`}><i /><i /><i /></div></li>}
        </ul>
        {below && <button className="dm-down" onClick={toEnd}>New messages<Icon n="save" size={15} /></button>}
      </div>
      {chat?.blocked
        ? <div className="dm-blocked"><span>You blocked {name}.</span><button className="btn" onClick={() => block(tag, false, name)}>Unblock</button></div>
        : <Composer tag={tag} name={name} box={box} shot={back?.photo} reply={reply} onReply={setReply} />}
      {menu && <ChatMenu p={person} onClose={() => setMenu(false)} onGone={close} />}
      {picked && <MsgMenu tag={tag} m={picked} onReply={() => answer(picked)} onClose={() => setPicked(null)} />}
      {view && <div className="dm-view"><button className="icon-btn" aria-label="Close photo" onClick={() => setView(null)}><Icon n="close" /></button><img src={view} alt="Photo from the chat" />
        <div className="row"><button className="btn" onClick={() => void sharePhoto(view)}><Icon n="share" size={18} />Share</button><button className="btn primary" onClick={() => void savePhoto(view)}><Icon n="save" size={18} />Save</button></div></div>}
    </>
  )
}

/** Big and bare for one emoji, smaller for a few, and nothing for ordinary text. */
const emojiClass = (text: string) => { const n = emojiCount(text); return n === 0 ? '' : n === 1 ? ' bare one' : n < 4 ? ' bare few' : ' bare' }

const Bubble = memo(function Bubble({ tag, m, name, day, first, last, read, onPick, onReply, onJump, onView }: {
  tag: string; m: DmMsg; name: string; day: boolean; first: boolean; last: boolean; read: boolean
  onPick: (m: DmMsg) => void; onReply: (m: DmMsg) => void; onJump: (id: number) => void; onView: (img: string) => void
}) {
  const li = useRef<HTMLLIElement>(null)
  const swipe = useRef({ id: -1, x: 0, y: 0, on: false, far: false, was: false }).current
  const hold = useHold(() => onPick(m))
  const pull = (px: number) => { li.current?.style.setProperty('--pull', `${px}px`); li.current?.classList.toggle('far', swipe.far) }
  const end = (reply: boolean) => {
    if (swipe.on && reply && swipe.far) onReply(m)
    swipe.was = swipe.on
    Object.assign(swipe, { id: -1, on: false, far: false })
    li.current?.classList.remove('pulling')
    pull(0)
  }
  const live = !m.gone
  // Swiping right answers a message. Up and down stays with the list (touch-action in the styles)
  const touch = live ? {
    ...hold.on,
    onPointerDown: (e: React.PointerEvent) => { hold.on.onPointerDown(e); if (e.pointerType !== 'mouse') Object.assign(swipe, { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, far: false, was: false }) },
    onPointerMove: (e: React.PointerEvent) => {
      hold.on.onPointerMove(e)
      if (swipe.id !== e.pointerId) return
      const dx = e.clientX - swipe.x
      if (!swipe.on) {
        if (dx < 10 || Math.abs(e.clientY - swipe.y) > dx) return
        swipe.on = true
        e.currentTarget.setPointerCapture(e.pointerId)
        li.current?.classList.add('pulling')
      }
      const far = dx > 56
      if (far && !swipe.far) navigator.vibrate?.(10)
      swipe.far = far
      pull(Math.max(0, Math.min(76, dx)))
    },
    onPointerUp: () => { hold.on.onPointerUp(); end(true) },
    onPointerCancel: () => { hold.on.onPointerCancel(); end(false) },
  } : {}
  const tapped = (run: () => void) => () => { if (!hold.took() && !swipe.was) run() }
  const bare = live && !m.img && !m.re ? emojiClass(m.text) : ''
  const marks = [m.their, m.my].filter(Boolean) as string[]
  return (
    <>
      {day && <li className="dm-day">{dayName(m.ts)}</li>}
      <li ref={li} data-id={m.id} className={`dm-msg${m.mine ? ' mine' : ''}${first ? ' first' : ''}${last ? ' last' : ''}${marks.length ? ' marked' : ''}`} {...touch}>
        <i className="dm-re" aria-hidden="true"><Icon n="reply" size={18} /></i>
        <div className={`bub${bare}${m.gone ? ' gone' : ''}${m.img ? ' pic' : ''}`}>
          {m.re && live && <button className="dm-quote" onClick={tapped(() => onJump(m.re!.id))}><b>{m.re.mine ? 'You' : name}</b><span>{gist(m.re)}</span></button>}
          {m.img && <Photo id={m.id} ratio={m.img} onOpen={(img) => tapped(() => onView(img))()} />}
          {m.gone ? <p>Message deleted</p> : m.text && <p>{m.text}</p>}
          {(last || bare !== '') && <small className="dm-time">{clock(m.ts)}{m.mine && live && <i className={read ? 'read' : ''} title={read ? 'Read' : 'Sent'}><Icon n={read ? 'ticks' : 'check'} size={14} /></i>}</small>}
          {marks.length > 0 && <button className="dm-marks" aria-label="Reactions" onClick={tapped(() => onPick(m))}>{[...new Set(marks)].join('')}{marks.length === 2 && marks[0] === marks[1] && <small>2</small>}</button>}
        </div>
        {live && <span className="dm-tools"><button aria-label="Reply" title="Reply" onClick={() => onReply(m)}><Icon n="reply" size={17} /></button><button aria-label="React and more" title="React and more" onClick={() => onPick(m)}><Icon n="smile" size={17} /></button></span>}
      </li>
    </>
  )
  // tag is part of what a bubble belongs to, so a changed chat never reuses one
}, (a, b) => a.m === b.m && a.tag === b.tag && a.name === b.name && a.day === b.day && a.first === b.first && a.last === b.last && a.read === b.read)

/** Fetched once it is about to be seen. */
function Photo({ id, ratio, onOpen }: { id: number; ratio: number; onOpen: (img: string) => void }) {
  const img = useDm((s) => s.imgs[id])
  const box = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (img !== undefined) return
    let t = 0
    const o = new IntersectionObserver(([e]) => { clearInterval(t); if (e.isIntersecting) { wantPhoto(id); t = window.setInterval(() => wantPhoto(id), 4500) } }, { rootMargin: '200px' })
    o.observe(box.current!)
    return () => { o.disconnect(); clearInterval(t) }
  }, [id, img])
  return <button ref={box} className="dm-photo" style={{ aspectRatio: ratio }} aria-label="Open photo" disabled={!img} onClick={() => img && onOpen(img)}>{img ? <img src={img} alt="Photo" /> : <span>{img === null ? 'This photo is no longer available' : ''}</span>}</button>
}

function Pending({ m }: { m: Sending }) {
  return (
    <li className="dm-msg mine first last">
      <div className={`bub${m.img || m.re ? '' : emojiClass(m.text)}${m.img ? ' pic' : ''}${m.failed ? ' failed' : ' going'}`}>
        {m.re && <span className="dm-quote"><b>Reply</b><span>{gist(m.re)}</span></span>}
        {m.img && <span className="dm-photo" style={{ aspectRatio: m.ratio }}><img src={m.img} alt="Photo" /></span>}
        {m.text && <p>{m.text}</p>}
        <small className="dm-time">{m.failed ? <>Not sent <button onClick={() => sayAgain(m)}>Try again</button><button onClick={() => forget(m.k)}>Remove</button></> : <Icon n="clock" size={13} />}</small>
      </div>
    </li>
  )
}

const EMOJI = '😀 😂 🤣 😊 😍 😘 😎 🤩 🥳 😜 🤔 😴 😭 😢 😡 🥺 😳 😱 🙄 🤗 🤭 🫶 👍 👎 👏 🙌 🙏 💪 👋 🤝 ✌️ 🤞 👌 🔥 ✨ ⭐ 💯 🎉 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💋 🎄 🎅 ⛄ ❄️ 🎁 🔔 🎶 🎸 🎡 🎢 🍕 🍗 ☕ 🍺 🐱 🐶'.split(' ')
const EmojiGrid = ({ on, pick }: { on?: string; pick: (e: string) => void }) => (
  // Pressing one leaves the box in focus, so the keyboard stays
  <div className="dm-emoji" onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault() }}>{EMOJI.map((e) => <button key={e} type="button" aria-pressed={on === e} onClick={() => pick(e)}>{e}</button>)}</div>
)

/** What a message you hold down offers. */
function MsgMenu({ tag, m, onReply, onClose }: { tag: string; m: DmMsg; onReply: () => void; onClose: () => void }) {
  const img = useDm((s) => s.imgs[m.id])
  const [more, setMore] = useState(false)
  const act = (run: () => void) => () => { run(); onClose() }
  const pick = (e: string) => { react(tag, m, e); onClose() }
  const copy = () => navigator.clipboard?.writeText(m.text).then(() => toast('Copied'), () => toast('Copying is blocked here.'))
  return (
    <Tray label="Message" onClose={onClose}>
      <div className="dm-reacts">{REACTIONS.map((e) => <button key={e} aria-label={`React ${e}`} aria-pressed={m.my === e} onClick={() => pick(e)}>{e}</button>)}<button aria-label="More emoji" aria-expanded={more} onClick={() => setMore(!more)}><Icon n="plus" size={20} /></button></div>
      {more && <EmojiGrid on={m.my} pick={pick} />}
      <button onClick={() => { onClose(); onReply() }}><Icon n="reply" size={20} />Reply</button>
      {m.text && <button onClick={act(() => void copy())}><Icon n="copy" size={20} />Copy text</button>}
      {img && <button onClick={act(() => void savePhoto(img))}><Icon n="save" size={20} />Save photo</button>}
      {m.mine && <Sure ask="Delete for both of you?" run={act(() => send({ t: 'dmUnsend', id: m.id }))}>Delete for everyone</Sure>}
    </Tray>
  )
}

/** What you were writing to each person, for when you come back to it. */
const drafts = new Map<string, string>()
function Composer({ tag, name, box, shot, reply, onReply }: { tag: string; name: string; shot?: { img: string; ratio: number }; box: React.RefObject<HTMLTextAreaElement | null>; reply: DmQuote | null; onReply: (q: DmQuote | null) => void }) {
  const [text, setText] = useState(drafts.get(tag) ?? '')
  const [photo, setPhoto] = useState<{ img: string; ratio: number } | null>(shot ?? null)
  const [tray, setTray] = useState<'photos' | 'emoji' | null>(null)
  const touch = useStore((s) => s.touch)
  useEffect(() => { if (!touch) box.current?.focus() }, [])
  useEffect(() => { if (text.trim()) drafts.set(tag, text); else drafts.delete(tag) }, [tag, text])
  // Grows with the text, up to a few lines
  useLayoutEffect(() => { const b = box.current; if (b) { b.style.height = '0'; b.style.height = `${Math.min(104, b.scrollHeight + 2)}px` } }, [text])
  const write = (v: string) => { setText(v); if (v.trim()) noteTyping(tag) }
  const submit = () => {
    const t = text.trim()
    if (!t && !photo) return
    say(tag, { text: t, ...(photo ?? {}), ...(reply && { re: reply }) })
    setText('')
    setPhoto(null)
    setTray(null)
    onReply(null)
  }
  const addEmoji = (e: string) => {
    const b = box.current
    const at = b && document.activeElement === b ? b.selectionStart : text.length
    const next = (text.slice(0, at) + e + text.slice(at)).slice(0, DM_MAX)
    write(next)
    requestAnimationFrame(() => { if (b && document.activeElement === b) b.setSelectionRange(at + e.length, at + e.length) })
  }
  return (
    <form className="dm-compose" onSubmit={(e) => { e.preventDefault(); submit() }}>
      {reply && <div className="dm-replying"><Icon n="reply" size={18} /><span><b>{reply.mine ? 'You' : name}</b><small>{gist(reply)}</small></span><button type="button" aria-label="Do not reply to it" onClick={() => onReply(null)}><Icon n="close" size={16} /></button></div>}
      {photo && <div className="dm-attached"><img src={photo.img} alt="Photo to send" /><button type="button" aria-label="Take the photo out" onClick={() => setPhoto(null)}><Icon n="close" size={16} /></button></div>}
      {tray === 'emoji' && <EmojiGrid pick={addEmoji} />}
      <div className="line">
        <button type="button" aria-label="Send a photo" title="Send a photo" onClick={() => setTray('photos')}><Icon n="gallery" size={22} /></button>
        <textarea ref={box} rows={1} value={text} maxLength={DM_MAX} enterKeyHint="send" autoComplete="off" aria-label={`Message ${name}`} placeholder={photo ? 'Add a caption' : 'Message'}
          onChange={(e) => write(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} />
        {!touch && <button type="button" aria-label="Emoji" title="Emoji" aria-pressed={tray === 'emoji'} onPointerDown={(e) => e.preventDefault()} onClick={() => setTray(tray === 'emoji' ? null : 'emoji')}><Icon n="smile" size={22} /></button>}
        {/* Keeps the keyboard up for the next message */}
        <button className="go" aria-label="Send" disabled={!text.trim() && !photo} onPointerDown={(e) => e.preventDefault()}><Icon n="send" size={19} /></button>
      </div>
      {tray === 'photos' && <PhotoPicker onCamera={() => toCamera(tag, reply)} onClose={() => setTray(null)} onPick={(p) => { setPhoto(p); setTray(null); if (!touch) box.current?.focus() }} />}
    </form>
  )
}

/** The camera, then photos from the Gallery app, made small enough to send. */
function PhotoPicker({ onPick, onCamera, onClose }: { onPick: (p: { img: string; ratio: number }) => void; onCamera: () => void; onClose: () => void }) {
  const shots = useShots()
  const busy = useRef(false)
  const pick = async (src: string) => {
    if (busy.current) return
    busy.current = true
    try {
      const i = new Image()
      i.src = src
      await i.decode()
      const c = document.createElement('canvas')
      c.width = i.naturalWidth
      c.height = i.naturalHeight
      c.getContext('2d')!.drawImage(i, 0, 0)
      onPick({ img: shrinkAny(c), ratio: Math.round((c.width / c.height) * 1000) / 1000 })
    } catch { toast('That photo could not be opened.') }
    busy.current = false
  }
  return (
    <div className="dm-picker" role="dialog" aria-label="Your photos">
      <header className="phone-bar"><button type="button" aria-label="Back to the chat" onClick={onClose}><Icon n="back" /></button><h2>Send a photo</h2></header>
      <ul className="gallery-grid">
        <li><button type="button" className="dm-cam" onClick={onCamera}><Icon n="camera" size={28} />Camera</button></li>
        {(shots ?? []).map((s) => <li key={s.id}><button type="button" aria-label={`Photo from ${dayName(s.ts)}, ${clock(s.ts)}`} onClick={() => void pick(s.img)}><img src={s.img} alt="" loading="lazy" />{s.kind === 'booth' && <em>Booth</em>}</button></li>)}
      </ul>
      {shots && !shots.length && <p className="dm-none">Snaps and photobooth prints you take are kept here too.</p>}
    </div>
  )
}
