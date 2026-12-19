import { BACKYARD, COSMOS, RESTROOMS, ZIP, ARCADE, BOOTHS, CARNIVAL, CATWALK, CLEARINGS, COASTER, FERRIS, GAME_BOOTHS, GROUND, KIDS, PARK, PATHS, PATH_W, PHOTO, PIT, RAMP, SHOPS, STAGE, STALLS, STATUS_MAX, TREE, ZONE_NAMES, inArena, teamOf } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { myEmotes, follow, hopOff, playEmote, toggleLight, waveLight } from '../lib/actions.ts'
import { setMaster } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { ents, me } from '../lib/runtime.ts'
import { usePeople } from './people.tsx'
import { GFX, LEVELS, type Level, detect } from '../lib/gfx.ts'
import { type PhoneApp, UI_SIZES, type UiSize, get, hueOf, isContact, set, toast, useStore } from '../lib/store.ts'
import { ChatBox, ChatLineView } from './Chat.tsx'
import { Face } from './Face.tsx'
import { InventoryApp } from './Inventory.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Camera, Snaps } from './Snap.tsx'
import { ContactsApp, PetsApp } from './Fun.tsx'
import { openOutfits } from './Editor.tsx'
import { Booth } from './Booth.tsx'
import { GalleryApp } from './Gallery.tsx'
import { useAdminWaiting } from '../lib/biz.ts'

const go = (phone: PhoneApp | null) => set({ phone })
export function Phone() {
  const app = useStore((s) => s.phone)
  // My stall and Admin are too big for a phone screen, so they open in a big window
  useEffect(() => { if (app === 'shop' || app === 'admin') set({ phone: null, modal: app === 'shop' ? { k: 'biz' } : { k: 'admin' } }) }, [app])
  if (!app || app === 'shop' || app === 'admin') return null
  if (app === 'camera' || app === 'edit') return <Camera />
  if (app === 'booth') return <Booth />
  return (
    <section className="phone" aria-label="Phone">
      <button className="icon-btn phone-close" aria-label="Close phone" onClick={() => go(null)}><Icon n="close" /></button>
      <div className={`phone-screen on-${app}`}>
        <StatusBar />
        {app === 'home' ? <Home /> : app === 'snaps' ? <Snaps /> : app === 'bag' ? <InventoryApp Bar={Bar} /> : app === 'poses' ? <Poses /> : app === 'messages' ? <Messages /> : app === 'map' ? <MapApp /> : app === 'contacts' ? <ContactsApp Bar={Bar} /> : app === 'pets' ? <PetsApp Bar={Bar} /> : app === 'gallery' ? <GalleryApp Bar={Bar} /> : <Settings />}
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

/** Each app has its own colors, so they are easy to find at a glance. */
const TINT: Partial<Record<IconName, [string, string]>> = {
  map: ['#4fc3f7', '#1e6fd9'], sky: ['#ffb84d', '#ff5d8f'], coin: ['#ffe066', '#f29f05'], pencil: ['#b388ff', '#6a3de8'], shop: ['#ff8a65', '#e0402a'],
  contacts: ['#64e0b4', '#16967a'], hanger: ['#ff8fc8', '#c2337a'], paw: ['#ffcf7a', '#d9822b'], user: ['#9fb4ff', '#4b5fd1'], gear: ['#c9d3dc', '#6b7a88'],
  bag: ['#ffd36e', '#c7841a'], smile: ['#ffe27a', '#ff9f43'], bolt: ['#ffef7a', '#ff7a2f'], shield: ['#ff7a7a', '#a8233a'], camera: ['#7d8bff', '#3341c9'],
  snaps: ['#ff7ab6', '#ff9f43'], chat: ['#6ff0a3', '#18a65a'], torch: ['#fff3b0', '#e0b52b'], gallery: ['#80e0ff', '#a05cff'], booth: ['#ff9ad5', '#7f5cff'],
}
function App({ n, label, badge, onClick, on, k }: { n: IconName; label: string; badge?: number; on?: boolean; onClick: () => void; k?: string }) {
  const [a, z] = TINT[n] ?? ['#f6f5f540', '#f6f5f51a']
  const touch = useStore((s) => s.touch)
  return <button className="app" aria-pressed={on} onClick={onClick} title={k && !touch ? `${label} (${k})` : undefined}><i style={{ '--a': a, '--z': z } as React.CSSProperties}><Icon n={n} size={26} />{badge ? <em>{badge}</em> : null}{k && !touch && <kbd className="k">{k}</kbd>}</i><span>{label}</span></button>
}

function Home() {
  const unread = useStore((s) => s.unreadDm)
  const fresh = useStore((s) => s.freshReplies.length + s.snaps.filter((x) => !x.mine && !s.seenSnaps.includes(x.id)).length)
  const light = useStore((s) => s.light)
  const online = useStore((s) => s.online)
  const zone = useStore((s) => s.zone)
  const waiting = useAdminWaiting()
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
        <App n="map" label="Map" k="M" onClick={() => go('map')} />
        <App n="sky" label="Super chat" onClick={() => set({ phone: null, modal: { k: 'super' } })} />
        <App n="coin" label="Coins" onClick={() => set({ phone: null, modal: { k: 'coins' } })} />
        <App n="pencil" label="Avatar" k="V" onClick={() => set({ phone: null, editing: true })} />
        <App n="shop" label="Store" onClick={() => set({ phone: null, modal: { k: 'store', tab: 'free' } })} />
        <App n="contacts" label="Contacts" k="K" onClick={() => go('contacts')} />
        <App n="hanger" label="Outfits" k="O" onClick={openOutfits} />
        <App n="paw" label="Pets" onClick={() => go('pets')} />
        <App n="user" label="Account" onClick={() => set({ phone: null, modal: { k: 'account' } })} />
        <App n="gear" label="Settings" onClick={() => go('settings')} />
        <App n="bag" label="Inventory" k="B" onClick={() => go('bag')} />
        <App n="gallery" label="Gallery" onClick={() => go('gallery')} />
        <App n="smile" label="Poses" onClick={() => go('poses')} />
        <App n="bolt" label="My stall" onClick={() => go('shop')} />
        {loadLocal('admin', false) && <App n="shield" label="Admin" badge={waiting ? waiting.topups + waiting.stalls + waiting.charity : 0} onClick={() => go('admin')} />}
      </div>
      <div className="dock">
        <App n="camera" label="Camera" k="C" onClick={() => go('camera')} />
        <App n="snaps" label="Snaps" badge={fresh} onClick={() => go('snaps')} />
        <App n="chat" label="Messages" k="N" badge={unread} onClick={() => go('messages')} />
        <App n="torch" label="Flash" k="L" on={light} onClick={toggleLight} />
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
      <rect width="300" height="600" fill="#0e2f28" />
      {Array.from({ length: 46 }, (_, i) => <circle key={i} cx={(i * 83) % 300} cy={(i * 137) % 430} r={1 + (i % 3) * 0.7} fill="#fff" opacity={0.3 + (i % 4) * 0.15} />)}
      <path d="M-20 250q90-120 170-60t180-70v90q-110 10-180 60t-170 60z" fill="#4fe3a0" opacity=".16" /><path d="M-20 200q90-100 170-50t180-60v50q-110 10-180 50t-170 50z" fill="#8f6bff" opacity=".16" />
      <path d="M0 440q80-60 160-20t140-30v210H0z" fill="#174a3e" />
      {[[30, 470, 1], [92, 455, 0.8], [255, 450, 1.1], [205, 462, 0.7]].map(([x, y, k]) => tree(x, y, k, '#0f3a30'))}
      <path d="M0 500q90-40 170-8t130-12v120H0z" fill="#cfe6dd" />
      {[[150, 512, 0.9], [276, 528, 0.7], [18, 540, 0.8]].map(([x, y, k]) => tree(x, y, k, '#1d5a47'))}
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
function Poses() {
  const strike = (run: () => void) => () => { go(null); run() }
  return (
    <>
      <Bar title="Poses" />
      <div className="poses">
        {myEmotes(get().owned).map((e) => <button key={e.label} className="btn" onClick={strike(() => playEmote(e.code))}>{e.label}</button>)}
        <button className="btn" onClick={strike(waveLight)}>Wave phone flash</button>
        <button className="btn" onClick={() => go('camera')}>Take a selfie</button>
        <p className="hint">Picking a pose puts the phone away. Walk to stop it.</p>
      </div>
    </>
  )
}

/** Places the map can teleport you to, with the tappable area around each. */
const AREA_SPOTS = [
  { name: 'Entrance', x: 0, z: 54.5, rect: { x0: -10, x1: 10, z0: 50, z1: 61 } },
  { name: 'Wishing tree', x: -39, z: 66, rect: { x0: -58, x1: -28, z0: 57, z1: 81 } },
  { name: 'Photobooth', x: -13.6, z: 71.5, rect: { x0: -30.3, x1: 3.1, z0: 57, z1: 78 } },
  { name: 'Arcade', x: 21, z: 72, rect: { x0: 5.2, x1: 36.7, z0: 66, z1: 78 } },
  { name: 'Fan pit', x: 0, z: 24, rect: { x0: -33.5, x1: 33.5, z0: -2.3, z1: 43.3 } },
  { name: 'Store', x: 46, z: 60, rect: { x0: 36.7, x1: 58, z0: 52.3, z1: 70 } },
  { name: 'Zip line', x: ZIP.x + ZIP.half + 1.6, z: ZIP.z, rect: { x0: -70, x1: -58, z0: 64, z1: 76 } },
  { name: 'Restrooms', x: RESTROOMS.x1 + 2, z: (RESTROOMS.z0 + RESTROOMS.z1) / 2, rect: { x0: -58, x1: -44, z0: -19, z1: -8.5 } },
  { name: 'Cosmos garden', x: 0, z: -12, rect: { x0: -44, x1: 58, z0: -19, z1: -8.5 } },
  { name: 'Fountain', x: -74, z: 76, rect: { x0: -104, x1: -58, z0: 57, z1: 81 } },
  { name: 'Carnival', x: -130, z: 4, rect: { x0: -156, x1: -104, z0: -8.5, z1: 20 } },
  { name: 'Ferris wheel', x: FERRIS.x - 3.5, z: FERRIS.z + 5, rect: { x0: -156, x1: -126, z0: 20, z1: 45 } },
] as const

/** What the map covers: the whole ground and the back yard behind the stage. */
const MAP = { ...GROUND, z0: BACKYARD.z0 }

function MapApp() {
  const ref = useRef<HTMLCanvasElement>(null)
  const view = useRef({ k: 1, x: 0, y: 0 })
  const [pick, setPick] = useState<{ name: string; x: number; z: number } | null>(null)
  useEffect(() => {
    const c = ref.current!
    const k = 6
    const m = 14
    c.width = (MAP.x1 - MAP.x0) * k + m * 2
    c.height = (MAP.z1 - MAP.z0) * k + m * 2
    const g = c.getContext('2d')!
    const X = (v: number) => (v - MAP.x0) * k + m
    const Z = (v: number) => (v - MAP.z0) * k + m
    const dot = (x: number, z: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill() }
    const box = (x0: number, z0: number, x1: number, z1: number, f: string, r = 8) => { g.fillStyle = f; g.beginPath(); g.roundRect(X(x0), Z(z0), (x1 - x0) * k, (z1 - z0) * k, r); g.fill() }
    const label = (t: string, x: number, z: number, size = 30) => { g.fillStyle = '#f6f5f5'; g.font = `600 ${size}px "Inter Variable", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, X(x), Z(z)) }
    const draw = () => {
      const v = view.current
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, c.width, c.height)
      g.setTransform(v.k, 0, 0, v.k, v.x, v.y)
      box(GROUND.x0, GROUND.z0, GROUND.x1, GROUND.z1, '#17463b', 36)
      // The back yard behind the stage: restrooms, cosmos fields and the zip line landings
      box(BACKYARD.x0, BACKYARD.z0, BACKYARD.x1, BACKYARD.z1 + 1, '#1d4a3c', 12)
      box(RESTROOMS.x0, RESTROOMS.z0, RESTROOMS.x1, RESTROOMS.z1, '#3f6fd8', 6)
      for (const f of COSMOS) box(f.x0, f.z0, f.x1, f.z1, '#c86f9c', 6)
      box(PIT.x0, PIT.z0, PIT.x1, PIT.z1, '#23604f', 12)
      box(-STAGE.x, STAGE.back, STAGE.x, STAGE.front, '#c83313')
      box(-CATWALK.x, STAGE.front, CATWALK.x, RAMP.z1, '#c83313', 4)
      box(PHOTO.x0, PHOTO.z0, PHOTO.x1, PHOTO.z1, '#2f7a66')
      box(ARCADE.x0, ARCADE.z0, ARCADE.x1, ARCADE.z1, '#4a3a8a')
      for (const s of STALLS) box(s.x - 2.6, s.z - 2.6, s.x + 2.6, s.z + 2.6, '#f6ead2', 6)
      for (const s of BOOTHS) box(s.x - 2.8, s.z - 2.8, s.x + 2.8, s.z + 2.8, '#f2bf2f', 6)
      dot(TREE.x, TREE.z, 34, '#4fc06a')
      // The park: a darker wood with paths and clearings
      box(PARK.x0, PARK.z0, PARK.x1, PARK.z1, '#0f3a30', 0)
      g.strokeStyle = '#a8a294'
      g.lineWidth = PATH_W * k
      g.lineCap = 'round'
      for (const line of PATHS) { g.beginPath(); line.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke() }
      for (const cl of CLEARINGS) dot(cl.x, cl.z, cl.r * k, '#2c6a55')
      // The carnival
      box(CARNIVAL.x0, CARNIVAL.z0, CARNIVAL.x1, CARNIVAL.z1, '#3a2a4a', 0)
      for (const b of GAME_BOOTHS) box(b.x - 3.6, b.z - 2.6, b.x + 3.6, b.z + 2.6, '#ff5d8f', 6)
      box(SHOPS.x0, SHOPS.z0, SHOPS.x1, SHOPS.z1, '#c8417a')
      box(KIDS.x0, KIDS.z0, KIDS.x1, KIDS.z1, '#2f8f5f')
      g.strokeStyle = '#8a3b6b'; g.lineWidth = 10
      g.beginPath(); g.moveTo(X(FERRIS.x), Z(FERRIS.z - FERRIS.r)); g.lineTo(X(FERRIS.x), Z(FERRIS.z + FERRIS.r)); g.stroke()
      box(-153.5, 58.4, -106, 79.5, '#2c4f7a')
      g.strokeStyle = '#c98bff'; g.lineWidth = 5; g.setLineDash([14, 10])
      for (const l of ZIP.lines) { g.beginPath(); g.moveTo(X(ZIP.x), Z(ZIP.z)); g.lineTo(X(l.x), Z(l.z)); g.stroke() }
      g.setLineDash([])
      dot(ZIP.x, ZIP.z, 14, '#c98bff')
      for (const l of ZIP.lines) dot(l.x, l.z, 12, '#c98bff')
      label('Stage', 0, -2.6); label('Pit', 0, 30, 34); label('Wishes', TREE.x, 76.5, 26); label('Photobooth', -13.6, 69); label('Arcade', 21, 74); label('Store', 39, 65.5, 26); label('Entrance', 0, 56, 26)
      label('Ngei Ngei Park', (PARK.x0 + PARK.x1) / 2, 26, 32); label('Open gym', -82, 41, 24); label('Fountain', -74, 76, 24)
      label('Games', -130, 4, 28); label('Shops', (SHOPS.x0 + SHOPS.x1) / 2, (SHOPS.z0 + SHOPS.z1) / 2, 24); label('Ferris wheel', FERRIS.x, FERRIS.z + 14, 24); label('Kids', (KIDS.x0 + KIDS.x1) / 2, (KIDS.z0 + KIDS.z1) / 2, 26); label('Roller coaster', -130, 68, 28); label('Station', COASTER.station.x, COASTER.station.z - 3, 20)
      label('Restrooms', (RESTROOMS.x0 + RESTROOMS.x1) / 2, (RESTROOMS.z0 + RESTROOMS.z1) / 2, 20); label('Cosmos garden', -19, -16.4, 24); label('Zip line', ZIP.x, ZIP.z - 5, 22)
      const s = get()
      for (const e of ents.values()) {
        if (inArena(e.pos.z)) continue
        const tag = s.players[e.id]?.tag
        dot(e.pos.x, e.pos.z, 5, tag && isContact(s, tag) ? hueOf(tag) : '#bfe6d8')
      }
      dot(me.pos.x, me.pos.z, 14, '#ffffff')
      dot(me.pos.x, me.pos.z, 9, '#c83313')
    }
    draw()
    const t = setInterval(draw, 250)
    // Zoom with the wheel, pan by dragging, teleport with a tap
    const v = view.current
    const at = (e: { clientX: number; clientY: number }) => {
      const r = c.getBoundingClientRect()
      return { px: e.clientX - r.left, py: e.clientY - r.top }
    }
    const zoomAt = (px: number, py: number, f: number) => {
      const nk = Math.max(0.5, Math.min(3, v.k * f))
      v.x = px - ((px - v.x) * nk) / v.k
      v.y = py - ((py - v.y) * nk) / v.k
      v.k = nk
    }
    const wheel = (e: WheelEvent) => { e.preventDefault(); const { px, py } = at(e); zoomAt(px, py, e.deltaY < 0 ? 1.15 : 1 / 1.15) }
    c.addEventListener('wheel', wheel, { passive: false })
    let down = 0
    let last: { px: number; py: number } | null = null
    let moved = false
    const pointers = new Map<number, { px: number; py: number }>()
    const downAt = (e: PointerEvent) => {
      const { px, py } = at(e)
      c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { px, py })
      down++
      last = { px, py }
      moved = false
      // Two fingers pinch to zoom
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d0 = Math.hypot(a.px - b.px, a.py - b.py)
        c.dataset.pinch = String(d0)
      }
    }
    const moveAt = (e: PointerEvent) => {
      const { px, py } = at(e)
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { px, py })
      if (down === 1 && last) {
        v.x += px - last.px
        v.y += py - last.py
        moved = moved || Math.hypot(px - last.px, py - last.py) > 4
        last = { px, py }
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.px - b.px, a.py - b.py)
        const d0 = Number(c.dataset.pinch || d)
        zoomAt((a.px + b.px) / 2, (a.py + b.py) / 2, d / d0)
        c.dataset.pinch = String(d)
      }
    }
    const upAt = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      down = Math.max(0, down - 1)
      last = null
      if (moved || down > 0 || pointers.size) return
      const { px, py } = at(e)
      // From screen pixels, through the view, back to world metres
      const wx = (px - v.x) / v.k / k + MAP.x0 - m / k
      const wz = (py - v.y) / v.k / k + MAP.z0 - m / k
      const spot = AREA_SPOTS.find((a) => wx > a.rect.x0 && wx < a.rect.x1 && wz > a.rect.z0 && wz < a.rect.z1)
      setPick(spot ? { name: spot.name, x: spot.x, z: spot.z } : null)
    }
    c.addEventListener('pointerdown', downAt)
    c.addEventListener('pointermove', moveAt)
    c.addEventListener('pointerup', upAt)
    c.addEventListener('pointercancel', upAt)
    return () => {
      clearInterval(t)
      c.removeEventListener('wheel', wheel)
      c.removeEventListener('pointerdown', downAt)
      c.removeEventListener('pointermove', moveAt)
      c.removeEventListener('pointerup', upAt)
      c.removeEventListener('pointercancel', upAt)
    }
  }, [])
  const go = () => {
    if (!pick) return
    const s = get()
    if (teamOf(s.war, s.myId) >= 0) {
      setPick(null)
      return toast('You are in a match. Finish it first.')
    }
    hopOff()
    follow(null)
    me.pos.set(pick.x, 0, pick.z)
    set({ phone: null })
    toast(`Teleported to ${pick.name}`)
  }
  return (
    <>
      <Bar title="Map" />
      <canvas ref={ref} className="map" />
      {pick && (
        <div className="map-go" role="dialog" aria-label="Teleport">
          <span>{pick.name}</span>
          <button className="btn primary" onClick={go}>Teleport</button>
          <button className="btn" aria-label="Cancel" onClick={() => setPick(null)}><Icon n="close" /></button>
        </div>
      )}
      <p className="hint">You are the red dot. Colored dots are your contacts. Pinch or scroll to zoom, drag to look around, and tap a place to teleport there.</p>
    </>
  )
}

function Pick<T extends string>({ label, all, now, pick, name }: { label: string; all: readonly T[]; now: T; pick: (v: T) => void; name: (v: T) => string }) {
  return <><span className="label">{label}</span><div className="seg">{all.map((v) => <button key={v} aria-pressed={v === now} onClick={() => pick(v)}>{name(v)}</button>)}</div></>
}
function Settings() {
  const volume = useStore((s) => s.volume)
  const level = useStore((s) => s.level)
  const quality = useStore((s) => s.quality)
  const ui = useStore((s) => s.ui)
  const login = useStore((s) => s.login)
  const blocked = useStore((s) => s.blocked)
  const players = useStore((s) => s.players)
  const names = useStore((s) => s.names)
  const colorContacts = useStore((s) => s.colorContacts)
  const myId = useStore((s) => s.myId)
  const [status, setStatus] = useState(() => players[myId]?.status ?? '')
  return (
    <>
      <Bar title="Settings" />
      <div className="settings">
        <label className="field"><span>Status line</span>
          <input maxLength={STATUS_MAX} value={status} placeholder="Shown under your name tag" onChange={(e) => setStatus(e.target.value)} onBlur={() => { const v = status.trim(); if (v !== (players[myId]?.status ?? '')) send({ t: 'status', text: v }) }} />
        </label>
        <label className="toggle"><span><b>Show names over heads</b><small>Names stay on in Gel Blaster War, in team colors.</small></span><input type="checkbox" checked={names} onChange={(e) => { set({ names: e.target.checked }); saveLocal('names', e.target.checked) }} /></label>
        <label className="toggle"><span><b>Color names for contacts</b><small>People you saved get a colorful name. Everyone else stays white.</small></span><input type="checkbox" checked={colorContacts} onChange={(e) => { set({ colorContacts: e.target.checked }); saveLocal('colorContacts', e.target.checked) }} /></label>
        <label className="field"><span>Volume {volume}%</span>
          <input type="range" min={0} max={100} value={volume} onChange={(e) => { const v = Number(e.target.value); set({ volume: v }); setMaster(v); saveLocal('volume', v) }} />
        </label>
        <Pick label="Size of buttons and text" all={Object.keys(UI_SIZES) as UiSize[]} now={ui} pick={(v) => { set({ ui: v }); saveLocal('ui', v) }} name={(v) => v[0].toUpperCase() + v.slice(1)} />
        <Pick label="Graphics" all={['auto', ...LEVELS] as Level[]} now={level} pick={(v) => { set({ level: v, quality: v === 'auto' ? detect() : v }); saveLocal('level', v) }} name={(v) => (v === 'auto' ? 'Auto' : GFX[v].name)} />
        <p className="hint">{level === 'auto' ? `Picked for this device: ${GFX[quality].name}. It steps down by itself if the picture gets choppy.` : level === 'super' ? 'Everything on. For strong computers and phones.' : level === 'low' ? 'For older phones. Fewer people in full detail.' : 'Auto picks this for you.'}</p>
        <button className="btn" onClick={() => set({ editing: true, phone: null })}><Icon n="hanger" size={18} />Edit avatar</button>
        <button className="btn" onClick={() => set({ modal: { k: 'account' }, phone: null })}><Icon n="user" size={18} />{login ? 'Your account' : 'Create ID or sign in'}</button>
        {/* Only on a device that has signed in to Admin once (the /admin page sets this) */}
        {loadLocal('admin', false) && <button className="btn" onClick={() => go('admin')}>Admin</button>}
        {blocked.length > 0 && <><span className="label">Blocked players</span><div className="chips">{blocked.map((id) => <button key={id} onClick={() => set({ blocked: blocked.filter((b) => b !== id) })}>Unblock {players[id]?.name ?? 'player'}</button>)}</div></>}
      </div>
    </>
  )
}
