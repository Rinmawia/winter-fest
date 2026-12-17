import { STAGE, STALLS, CABINETS, PIT_R, TREE, WORLD_R, CATWALK, RAMP, ZONE_NAMES } from '@winter-fest/shared'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { EMOTES, playEmote, toggleLight, waveLight } from '../lib/actions.ts'
import { setMaster } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { ents, me } from '../lib/runtime.ts'
import { usePeople } from './people.tsx'
import { type PhoneApp, type Quality, get, set, useStore } from '../lib/store.ts'
import { ChatBox, ChatLineView } from './Chat.tsx'
import { Face } from './Face.tsx'
import { BagItems } from './Hud.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Camera, Snaps } from './Snap.tsx'

const go = (phone: PhoneApp | null) => set({ phone })
// These bring the Supabase client with them, which most players never need
const Shop = lazy(() => import('../portal/Shop.tsx'))
const Admin = lazy(() => import('../portal/Admin.tsx'))

export function Phone() {
  const app = useStore((s) => s.phone)
  if (!app) return null
  if (app === 'camera' || app === 'edit') return <Camera />
  return (
    <section className="phone" aria-label="Phone">
      <button className="icon-btn phone-close" aria-label="Close phone" onClick={() => go(null)}><Icon n="close" /></button>
      <div className={`phone-screen on-${app}`}>
        <StatusBar />
        {app === 'home' ? <Home /> : app === 'snaps' ? <Snaps /> : app === 'bag' ? <BagApp /> : app === 'poses' ? <Poses /> : app === 'shop' ? <Work title="My shop"><Shop /></Work> : app === 'admin' ? <Work title="Admin"><Admin /></Work> : app === 'messages' ? <Messages /> : app === 'map' ? <MapApp /> : <Settings />}
        <button className="phone-home" aria-label={app === 'home' ? 'Put phone away' : 'Home screen'} onClick={() => go(app === 'home' ? null : 'home')} />
      </div>
    </section>
  )
}

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5000)
    return () => clearInterval(t)
  }, [])
  return now
}
function StatusBar() {
  const now = useClock()
  const online = useStore((s) => s.conn === 'online')
  const light = useStore((s) => s.light)
  return (
    <div className="status-bar" aria-hidden="true">
      <span>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false })}</span>
      <i className="island">{light && <Icon n="torch" size={13} />}</i>
      <svg width="56" height="14" viewBox="0 0 56 14" fill="currentColor">
        {[4, 7, 10, 13].map((h, i) => <rect key={h} x={i * 5} y={13 - h} width="3.4" height={h} rx="1" opacity={online ? 1 : 0.3} />)}
        <rect x="27" y="1.5" width="23" height="11" rx="3.4" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".6" /><rect x="29.4" y="3.9" width="15" height="6.2" rx="1.6" /><rect x="51.6" y="5" width="2" height="4" rx="1" opacity=".6" />
      </svg>
    </div>
  )
}

function App({ n, label, c, badge, onClick, on }: { n: IconName; label: string; c: string; badge?: number; on?: boolean; onClick: () => void }) {
  return <button className="app" aria-pressed={on} onClick={onClick}><i style={{ background: c }}><Icon n={n} size={30} />{badge ? <em>{badge}</em> : null}</i><span>{label}</span></button>
}

function Home() {
  const unread = useStore((s) => s.unreadDm)
  const fresh = useStore((s) => s.freshReplies.length + s.snaps.filter((x) => !x.mine && !s.seenSnaps.includes(x.id)).length)
  const light = useStore((s) => s.light)
  const online = useStore((s) => s.online)
  const zone = useStore((s) => s.zone)
  const now = useClock()
  return (
    <div className="home">
      <Wallpaper />
      <div className="lock">
        <p>{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <time>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false })}</time>
      </div>
      <button className="widget" onClick={() => go('map')}><span><b>{ZONE_NAMES[zone]}</b><small>{online === 1 ? 'Just you here' : `${online} people at the fest`}</small></span><Icon n="map" /></button>
      <div className="apps">
        <App n="map" label="Map" c="#7fd6ff" onClick={() => go('map')} />
        <App n="sky" label="Super chat" c="#ff8fdb" onClick={() => set({ phone: null, modal: { k: 'super' } })} />
        <App n="coin" label="Coins" c="#ffb84d" onClick={() => set({ phone: null, modal: { k: 'coins' } })} />
        <App n="gear" label="Settings" c="#c4d0dc" onClick={() => go('settings')} />
        <App n="bag" label="Bag" c="#ff9d80" onClick={() => go('bag')} />
        <App n="smile" label="Poses" c="#ffe08a" onClick={() => go('poses')} />
        <App n="shop" label="My shop" c="#8fe3a8" onClick={() => go('shop')} />
        {loadLocal('admin', false) && <App n="shield" label="Admin" c="#b9c6ff" onClick={() => go('admin')} />}
      </div>
      <div className="dock">
        <App n="camera" label="Camera" c="#ffd166" onClick={() => go('camera')} />
        <App n="snaps" label="Snaps" c="#ff8f3d" badge={fresh} onClick={() => go('snaps')} />
        <App n="chat" label="Messages" c="#5ff0b0" badge={unread} onClick={() => go('messages')} />
        <App n="torch" label="Flash" c={light ? '#ffffff' : '#3b5573'} on={light} onClick={toggleLight} />
      </div>
      {light && <button className="btn primary wave" onClick={() => { go(null); waveLight() }}>Wave with the flash</button>}
    </div>
  )
}
/** The grove at night. */
function Wallpaper() {
  const tree = (x: number, y: number, k: number, c: string) => <path key={x} fill={c} d={`M${x} ${y - 70 * k}l${18 * k} ${26 * k}h${-8 * k}l${16 * k} ${24 * k}h${-9 * k}l${17 * k} ${26 * k}h${-68 * k}l${17 * k} ${-26 * k}h${-9 * k}l${16 * k} ${-24 * k}h${-8 * k}z`} />
  return (
    <svg className="wallpaper" viewBox="0 0 300 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="300" height="600" fill="#173a5c" />
      {Array.from({ length: 46 }, (_, i) => <circle key={i} cx={(i * 83) % 300} cy={(i * 137) % 430} r={1 + (i % 3) * 0.7} fill="#fff" opacity={0.3 + (i % 4) * 0.15} />)}
      <path d="M0 440q80-60 160-20t140-30v210H0z" fill="#24507a" />
      {[[30, 470, 1], [92, 455, 0.8], [255, 450, 1.1], [205, 462, 0.7]].map(([x, y, k]) => tree(x, y, k, '#12304b'))}
      <path d="M0 500q90-40 170-8t130-12v120H0z" fill="#dcebf7" />
      {[[150, 512, 0.9], [276, 528, 0.7], [18, 540, 0.8]].map(([x, y, k]) => tree(x, y, k, '#1f6b50'))}
    </svg>
  )
}
function Bar({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="phone-bar"><button aria-label="Back" onClick={() => go('home')}><Icon n="back" /></button><h2>{title}</h2>{children}</header>
}
function Messages() {
  // A reply to a snap opens the conversation with whoever wrote it
  const [to, setTo] = useState<string | null>(get().dmWith)
  const name = useStore((s) => (to ? s.players[to]?.name : undefined))
  const { list, search } = usePeople()
  const lines = useStore((s) => s.lines)
  const end = useRef<HTMLLIElement>(null)
  useEffect(() => { set({ unreadDm: 0, dmWith: null }) }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [lines, to])
  const dms = lines.filter((l) => l.to)
  if (to) {
    const thread = dms.filter((l) => l.id === to || l.to === to)
    return (
      <>
        <header className="phone-bar"><button aria-label="Back" onClick={() => setTo(null)}><Icon n="back" /></button><h2>{name ?? 'Left the fest'}</h2></header>
        <ul className="rows thread">{!thread.length && <li className="empty">Only the two of you can read this.</li>}{thread.map((l) => <ChatLineView key={l.key} l={l} />)}<li ref={end} /></ul>
        {name !== undefined && <ChatBox to={to} onSent={() => {}} />}
      </>
    )
  }
  return (
    <>
      <Bar title="Messages" />
      {search}
      <ul className="rows">
        {!list.length && <li className="empty">{search ? 'Nobody here has that name.' : 'Nobody else is here yet.'}</li>}
        {list.map((p) => {
          const last = dms.findLast((l) => l.id === p.id || l.to === p.id)
          return <li key={p.id}><button onClick={() => setTo(p.id)}><Face name={p.name} look={p.look} size={44} /><span><b>{p.name}</b><small>{last?.text ?? 'Start a private chat'}</small></span></button></li>
        })}
      </ul>
    </>
  )
}

function Work({ title, children }: { title: string; children: React.ReactNode }) {
  return <><Bar title={title} /><div className="work"><Suspense fallback={<p>Loading…</p>}>{children}</Suspense></div></>
}
function BagApp() {
  return <><Bar title="Bag" /><div className="bag-app"><BagItems onClose={() => go(null)} /></div></>
}
function Poses() {
  const strike = (run: () => void) => () => { go(null); run() }
  return (
    <>
      <Bar title="Poses" />
      <div className="poses">
        {EMOTES.map((e) => <button key={e.label} className="btn" onClick={strike(() => playEmote(e.code))}>{e.label}</button>)}
        <button className="btn" onClick={strike(waveLight)}>Wave phone flash</button>
        <button className="btn" onClick={() => go('camera')}>Take a selfie</button>
        <p className="hint">Picking a pose puts the phone away. Walk to stop it.</p>
      </div>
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
        <button className="btn" onClick={() => go('admin')}>Admin sign in</button>
        {blocked.length > 0 && <><span className="label">Blocked players</span><div className="chips">{blocked.map((id) => <button key={id} onClick={() => set({ blocked: blocked.filter((b) => b !== id) })}>Unblock {players[id]?.name ?? 'player'}</button>)}</div></>}
      </div>
    </>
  )
}
