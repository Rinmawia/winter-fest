import { CAPTION_MAX, SNAP_TTL_MS, STAGE, STALLS, CABINETS, PIT_R, TREE, WORLD_R, CATWALK, RAMP } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { blip, setMaster } from '../lib/audio.ts'
import { saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { cam, capture, ents, me } from '../lib/runtime.ts'
import { type PhoneApp, type Quality, get, set, toast, useStore } from '../lib/store.ts'
import { ChatBox, ChatLineView } from './Chat.tsx'
import { Icon, type IconName } from './Icon.tsx'

const go = (phone: PhoneApp | null) => set({ phone })

export function Phone() {
  const app = useStore((s) => s.phone)
  if (!app) return null
  if (app === 'camera') return <Camera />
  return (
    <section className="phone" aria-label="Phone">
      <div className="phone-screen">
        {app === 'home' ? <Home /> : app === 'snaps' ? <Snaps /> : app === 'messages' ? <Messages /> : app === 'map' ? <MapApp /> : <Settings />}
      </div>
      <button className="phone-home" aria-label={app === 'home' ? 'Put phone away' : 'Home screen'} onClick={() => go(app === 'home' ? null : 'home')} />
    </section>
  )
}

function App({ n, label, c, badge, onClick }: { n: IconName; label: string; c: string; badge?: number; onClick: () => void }) {
  return <button className="app" onClick={onClick}><i style={{ background: c }}><Icon n={n} size={30} />{badge ? <em>{badge}</em> : null}</i>{label}</button>
}

function Home() {
  const unread = useStore((s) => s.unreadDm)
  const fresh = useStore((s) => s.snaps.filter((x) => !s.seenSnaps.includes(x.id) && x.from !== s.me?.name).length)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="home">
      <time>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
      <p>{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <div className="apps">
        <App n="camera" label="Camera" c="#ffd166" onClick={() => go('camera')} />
        <App n="smile" label="Snaps" c="#ff8f3d" badge={fresh} onClick={() => go('snaps')} />
        <App n="chat" label="Messages" c="#5ff0b0" badge={unread} onClick={() => go('messages')} />
        <App n="map" label="Map" c="#7fd6ff" onClick={() => go('map')} />
        <App n="sky" label="Super chat" c="#ff8fdb" onClick={() => set({ phone: null, modal: { k: 'super' } })} />
        <App n="coin" label="Coins" c="#ffb84d" onClick={() => set({ phone: null, modal: { k: 'coins' } })} />
        <App n="gear" label="Settings" c="#b9c6d3" onClick={() => go('settings')} />
      </div>
    </div>
  )
}
function Bar({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="phone-bar"><button aria-label="Back" onClick={() => go('home')}><Icon n="back" /></button><h2>{title}</h2>{children}</header>
}
const ago = (ts: number) => {
  const m = Math.floor((Date.now() - ts) / 60000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`
}

function Snaps() {
  const snaps = useStore((s) => s.snaps)
  const seen = useStore((s) => s.seenSnaps)
  const imgs = useStore((s) => s.snapImgs)
  const [open, setOpen] = useState<number | null>(null)
  const live = snaps.filter((s) => Date.now() - s.ts < SNAP_TTL_MS).reverse()
  const snap = live.find((s) => s.id === open)
  const view = (id: number) => {
    setOpen(id)
    if (!(id in imgs)) send({ t: 'snapGet', id })
    if (!seen.includes(id)) {
      const seenSnaps = [...seen, id].slice(-200)
      set({ seenSnaps })
      saveLocal('seen', seenSnaps)
    }
  }
  if (snap) {
    const img = imgs[snap.id]
    return (
      <button className="snap-view" onClick={() => setOpen(null)} aria-label="Close snap">
        {img ? <img src={img} alt={snap.caption || `Snap from ${snap.from}`} /> : <p>{img === null ? 'This snap is gone.' : 'Opening…'}</p>}
        <span className="snap-from"><b>{snap.from}</b> {ago(snap.ts)}</span>
        {snap.caption && <span className="snap-caption">{snap.caption}</span>}
      </button>
    )
  }
  return (
    <>
      <Bar title="Snaps"><button aria-label="New snap" onClick={() => go('camera')}><Icon n="camera" /></button></Bar>
      <ul className="rows">
        {!live.length && <li className="empty">No snaps yet. Take one of the stage and post it to everyone. Snaps last 24 hours.</li>}
        {live.map((s) => (
          <li key={s.id}>
            <button onClick={() => view(s.id)}>
              <i className={seen.includes(s.id) ? 'dot seen' : 'dot'} />
              <span><b>{s.from}</b><small>{s.everyone ? 'To everyone' : 'Just for you'}, {ago(s.ts)}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Camera() {
  const [shot, setShot] = useState<string | null>(null)
  const [selfie, setSelfie] = useState(false)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const preset = useRef(get().chatTo)
  const [caption, setCaption] = useState('')
  const [to, setTo] = useState<string[] | 'all'>(preset.current ? [preset.current] : 'all')
  useEffect(() => {
    const pitch = cam.pitch
    cam.photo = true
    cam.pitch = 0
    return () => {
      if (cam.selfie) cam.yaw += Math.PI
      cam.photo = cam.selfie = false
      cam.pitch = pitch
    }
  }, [])
  // Flipping turns the avatar around, so the view you were framing becomes the backdrop
  useEffect(() => { cam.selfie = selfie }, [selfie])
  const others = Object.values(players).filter((p) => p.id !== myId)
  const pick = (id: string) => setTo((t) => (t === 'all' ? [id] : t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))
  const chosen = to === 'all' ? 'all' : to.filter((id) => players[id])

  if (shot) {
    const post = () => {
      send({ t: 'snap', img: shot, caption, to: chosen })
      blip('good')
      if (chosen === 'all') toast('Posted to everyone')
      go(null)
    }
    return (
      <section className="snap-send panel" aria-label="Send snap">
        <img src={shot} alt="Your snap" />
        <div>
          <label className="field"><span>Caption</span><input value={caption} maxLength={CAPTION_MAX} placeholder="Optional" onChange={(e) => setCaption(e.target.value)} /></label>
          <span className="label">Send to</span>
          <div className="chips scroll">
            <button aria-pressed={to === 'all'} onClick={() => setTo('all')}>Everyone</button>
            {others.map((p) => <button key={p.id} aria-pressed={to !== 'all' && to.includes(p.id)} onClick={() => pick(p.id)}>{p.name}</button>)}
          </div>
          <footer><button className="btn" onClick={() => setShot(null)}>Retake</button><button className="btn primary grow" disabled={!chosen.length} onClick={post}>Send snap</button></footer>
        </div>
      </section>
    )
  }
  return (
    <div className="viewfinder">
      <div className="frame" />
      <div className="shutter-row">
        <button className="round" aria-label="Close camera" onClick={() => go('home')}><Icon n="close" /></button>
        <button className="shutter" aria-label="Take snap" onClick={() => { blip('shutter'); const img = capture.take?.(); if (img) setShot(img) }} />
        <button className="round" aria-label={selfie ? 'Back camera' : 'Selfie camera'} onClick={() => { cam.yaw += Math.PI; setSelfie(!selfie) }}><Icon n="flip" /></button>
      </div>
    </div>
  )
}

function Messages() {
  const [to, setTo] = useState<string | null>(null)
  const players = useStore((s) => s.players)
  const myId = useStore((s) => s.myId)
  const lines = useStore((s) => s.lines)
  const end = useRef<HTMLLIElement>(null)
  useEffect(() => { set({ unreadDm: 0 }) }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [lines, to])
  const dms = lines.filter((l) => l.to)
  if (to) {
    const thread = dms.filter((l) => l.id === to || l.to === to)
    return (
      <>
        <header className="phone-bar"><button aria-label="Back" onClick={() => setTo(null)}><Icon n="back" /></button><h2>{players[to]?.name ?? 'Left the fest'}</h2></header>
        <ul className="rows thread">{!thread.length && <li className="empty">Only the two of you can read this.</li>}{thread.map((l) => <ChatLineView key={l.key} l={l} />)}<li ref={end} /></ul>
        {players[to] && <ChatBox to={to} onSent={() => {}} />}
      </>
    )
  }
  const others = Object.values(players).filter((p) => p.id !== myId)
  return (
    <>
      <Bar title="Messages" />
      <ul className="rows">
        {!others.length && <li className="empty">Nobody else is here yet.</li>}
        {others.map((p) => {
          const last = dms.findLast((l) => l.id === p.id || l.to === p.id)
          return <li key={p.id}><button onClick={() => setTo(p.id)}><span><b>{p.name}</b><small>{last?.text ?? 'Start a private chat'}</small></span></button></li>
        })}
      </ul>
    </>
  )
}

function MapApp() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const S = 560
    c.width = c.height = S
    const g = c.getContext('2d')!
    const k = S / 2 / (WORLD_R + 3)
    const X = (v: number) => S / 2 + v * k
    const dot = (x: number, z: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(X(x), X(z), r, 0, 7); g.fill() }
    const label = (t: string, x: number, z: number) => { g.fillStyle = '#eef4f7'; g.font = '700 24px "Rubik Variable", sans-serif'; g.textAlign = 'center'; g.fillText(t, X(x), X(z)) }
    const draw = () => {
      g.clearRect(0, 0, S, S)
      dot(0, 0, WORLD_R * k, '#24405e')
      dot(0, 0, PIT_R * k, '#375880')
      g.fillStyle = '#0f1d2b'
      g.fillRect(X(-STAGE.x), X(STAGE.back), STAGE.x * 2 * k, (STAGE.front - STAGE.back) * k)
      g.fillRect(X(-CATWALK.x), X(STAGE.front), CATWALK.x * 2 * k, (RAMP.z1 - STAGE.front) * k)
      for (const s of STALLS) dot(s.x, s.z, 9, '#ff8f3d')
      for (const s of CABINETS) dot(s.x, s.z, 9, '#b98cff')
      dot(TREE.x, TREE.z, 22, '#2fb58a')
      label('Stage', 0, -10); label('Pit', 0, 25); label('Stalls', -52, 40); label('Arcade', 50, -15); label('Wishes', 0, -57); label('Entrance', 0, 60)
      for (const e of ents.values()) dot(e.pos.x, e.pos.z, 6, '#eef4f7')
      dot(me.pos.x, me.pos.z, 13, '#ffffff')
      dot(me.pos.x, me.pos.z, 9, '#e5383b')
    }
    draw()
    const t = setInterval(draw, 250)
    return () => clearInterval(t)
  }, [])
  return <><Bar title="Map" /><canvas ref={ref} className="map" /><p className="hint">You are the red dot.</p></>
}

function Settings() {
  const volume = useStore((s) => s.volume)
  const quality = useStore((s) => s.quality)
  const blocked = useStore((s) => s.blocked)
  const players = useStore((s) => s.players)
  return (
    <>
      <Bar title="Settings" />
      <div className="settings">
        <label className="field"><span>Volume {volume}%</span>
          <input type="range" min={0} max={100} value={volume} onChange={(e) => { const v = Number(e.target.value); set({ volume: v }); setMaster(v); saveLocal('volume', v) }} />
        </label>
        <span className="label">Graphics</span>
        <div className="chips">
          {(['low', 'high'] as Quality[]).map((q) => <button key={q} aria-pressed={q === quality} onClick={() => { set({ quality: q }); saveLocal('quality', q) }}>{q === 'low' ? 'Smooth' : 'Detailed'}</button>)}
        </div>
        <button className="btn" onClick={() => set({ phase: 'create', phone: null })}>Change avatar</button>
        {blocked.length > 0 && <><span className="label">Blocked players</span><div className="chips">{blocked.map((id) => <button key={id} onClick={() => set({ blocked: blocked.filter((b) => b !== id) })}>Unblock {players[id]?.name ?? 'player'}</button>)}</div></>}
      </div>
    </>
  )
}
