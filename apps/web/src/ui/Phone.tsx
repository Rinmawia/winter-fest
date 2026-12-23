import { RN, RN_ARCHES, RN_LANES, RN_ROAD, RN_STORES, CAFE, BACKYARD, COSMOS, RESTROOMS, ZIP, ARCADE, BOOTHS, CARNIVAL, CATWALK, CLEARINGS, COASTER, FERRIS, GAME_BOOTHS, GROUND, KIDS, PARK, PATHS, PATH_W, PHOTO, PIT, RAMP, SHOPS, STAGE, STALLS, STATUS_MAX, TREE, ZONE_NAMES, hill, inArena, inWorld, solidAt, teamOf } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { myEmotes, follow, hopOff, playEmote, toggleLight, waveLight } from '../lib/actions.ts'
import { setMaster, setStageVolume } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { ents, me } from '../lib/runtime.ts'
import { usePeople } from './people.tsx'
import { autoLevel } from '../lib/crash.ts'
import { GFX, LEVELS, type Level } from '../lib/gfx.ts'
import { type PhoneApp, UI_SIZES, type UiSize, get, hueOf, isContact, set, setPopups, toast, useStore } from '../lib/store.ts'
import { ChatBox, ChatLineView } from './Chat.tsx'
import { Face } from './Face.tsx'
import { InventoryApp } from './Inventory.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Camera, Snaps } from './Snap.tsx'
import { ContactsApp, PetsApp } from './Fun.tsx'
import { ArmsApp } from './Arms.tsx'
import { openOutfits } from './Editor.tsx'
import { Booth } from './Booth.tsx'
import { GalleryApp } from './Gallery.tsx'
import { TaxiApp, WorkApp, jobPins } from './Jobs.tsx'
import { mustRide } from '../lib/jobs.ts'
import { MusicApp } from './Music.tsx'
import { useAdminWaiting } from '../lib/biz.ts'
import { startTour } from './Tour.tsx'
import { stageSound, turnOnStageSound } from '../scene/MainScreen.tsx'

const go = (phone: PhoneApp | null) => set({ phone })
export function Phone() {
  const app = useStore((s) => s.phone)
  // My stall and Admin are too big for a phone screen, so they open in a big window
  useEffect(() => { if (app === 'shop' || app === 'admin') set({ phone: null, modal: app === 'shop' ? { k: 'biz' } : { k: 'admin' } }) }, [app])
  if (!app || app === 'shop' || app === 'admin') return null
  if (app === 'camera' || app === 'edit') return <Camera />
  if (app === 'booth') return <Booth />
  return (
    <>
    {/* A tap anywhere outside the phone puts it away */}
    <div className="phone-scrim" aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); go(null) }} />
    <section className="phone" aria-label="Phone">
      <button className="icon-btn phone-close" aria-label="Close phone" onClick={() => go(null)}><Icon n="close" /></button>
      <div className={`phone-screen on-${app}`}>
        <StatusBar />
        {app === 'home' ? <Home /> : app === 'taxi' ? <TaxiApp Bar={Bar} /> : app === 'work' ? <WorkApp Bar={Bar} /> : app === 'snaps' ? <Snaps /> : app === 'bag' ? <InventoryApp Bar={Bar} /> : app === 'poses' ? <Poses /> : app === 'messages' ? <Messages /> : app === 'map' ? <MapApp /> : app === 'contacts' ? <ContactsApp Bar={Bar} /> : app === 'pets' ? <PetsApp Bar={Bar} /> : app === 'arms' ? <ArmsApp Bar={Bar} /> : app === 'gallery' ? <GalleryApp Bar={Bar} /> : app === 'music' ? <MusicApp Bar={Bar} /> : <Settings />}
        <button className="phone-home" aria-label={app === 'home' ? 'Put phone away' : 'Home screen'} onClick={() => go(app === 'home' ? null : 'home')} />
      </div>
    </section>
    </>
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
  snaps: ['#ff7ab6', '#ff9f43'], chat: ['#6ff0a3', '#18a65a'], torch: ['#fff3b0', '#e0b52b'], gallery: ['#80e0ff', '#a05cff'], booth: ['#ff9ad5', '#7f5cff'], taxi: ['#5ff0b0', '#12806a'], helmet: ['#ffdf4d', '#e59a00'],
}
function App({ n, label, badge, onClick, on, k }: { n: IconName; label: string; badge?: number; on?: boolean; onClick: () => void; k?: string }) {
  const [a, z] = TINT[n] ?? ['#f6f5f540', '#f6f5f51a']
  const touch = useStore((s) => s.touch)
  return <button className="app" data-tour={label} aria-pressed={on} onClick={onClick} title={k && !touch ? `${label} (${k})` : undefined}><i style={{ '--a': a, '--z': z } as React.CSSProperties}><Icon n={n} size={26} />{badge ? <em>{badge}</em> : null}{k && !touch && <kbd className="k">{k}</kbd>}</i><span>{label}</span></button>
}

function Home() {
  const unread = useStore((s) => s.unreadDm)
  const fresh = useStore((s) => s.freshReplies.length + s.snaps.filter((x) => !x.mine && !s.seenSnaps.includes(x.id)).length)
  const light = useStore((s) => s.light)
  const online = useStore((s) => s.online)
  const zone = useStore((s) => s.zone)
  const waiting = useAdminWaiting()
  const job = useStore((s) => s.job)
  const signed = useStore((s) => s.rider.signed)
  const toRate = useStore((s) => s.rate !== null)
  const offers = useStore((s) => s.jobs.length)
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
        <App n="taxi" label="Taxi & food" badge={job?.role === 'customer' || toRate ? 1 : 0} onClick={() => go('taxi')} />
        {signed && <App n="helmet" label="Hnaruak" badge={job?.role === 'rider' ? 1 : offers} onClick={() => go('work')} />}
        <App n="shop" label="Store" onClick={() => set({ phone: null, modal: { k: 'store', tab: 'free' } })} />
        <App n="contacts" label="Contacts" k="K" onClick={() => go('contacts')} />
        <App n="hanger" label="Outfits" k="O" onClick={openOutfits} />
        <App n="paw" label="Pets" onClick={() => go('pets')} />
        <App n="rifle" label="Weapons" onClick={() => go('arms')} />
        <App n="user" label="Account" onClick={() => set({ phone: null, modal: { k: 'account' } })} />
        <App n="gear" label="Settings" onClick={() => go('settings')} />
        <App n="bag" label="Inventory" k="B" onClick={() => go('bag')} />
        <App n="gallery" label="Gallery" onClick={() => go('gallery')} />
        <App n="music" label="Music" onClick={() => go('music')} />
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
        {myEmotes(get().owned, get().players[get().myId]?.look.legend).map((e) => <button key={e.label} className="btn" onClick={strike(() => playEmote(e.code, e.ms))}>{e.label}</button>)}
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
  { name: 'Ramhlun North', x: RN_ARCHES[0].x, z: RN_ARCHES[0].z + 3.4, rect: { x0: RN.x0, x1: RN.x1, z0: RN.z0, z1: BACKYARD.z0 } },
  { name: 'Cosmos garden', x: 0, z: -12, rect: { x0: -44, x1: 58, z0: -19, z1: -8.5 } },
  { name: 'Zip line', x: -74, z: 76, rect: { x0: -104, x1: -58, z0: 57, z1: 81 } },
  { name: 'Carnival', x: -130, z: 4, rect: { x0: -156, x1: -104, z0: -8.5, z1: 20 } },
  { name: 'Ferris wheel', x: FERRIS.x - 3.5, z: FERRIS.z + 5, rect: { x0: -156, x1: -126, z0: 20, z1: 45 } },
] as const

/** What the map covers: the whole ground, the back yard behind the stage and Ramhlun North behind that. */
const MAP = { ...GROUND, z0: RN.z0 }
/** Map labels, in world metres, with how far you must zoom in before the small ones show (pixels per metre). */
const LABELS: { t: string; x: number; z: number; big?: boolean; min?: number }[] = [
  { t: 'Stage', x: 0, z: -2.6, big: true }, { t: 'Fan pit', x: 0, z: 30, big: true }, { t: 'Wishing tree', x: TREE.x, z: 76.5 }, { t: 'Photobooth', x: -13.6, z: 69 },
  { t: 'Arcade', x: 21, z: 74 }, { t: 'Store', x: 39, z: 65.5 }, { t: 'Entrance', x: 0, z: 56 }, { t: 'Ngei Ngei Park', x: (PARK.x0 + PARK.x1) / 2, z: 26, big: true },
  { t: 'Open gym', x: -82, z: 41, min: 2.2 }, { t: 'Carnival games', x: -130, z: 4 }, { t: 'Shops', x: (SHOPS.x0 + SHOPS.x1) / 2, z: (SHOPS.z0 + SHOPS.z1) / 2, min: 2.2 },
  { t: 'Ferris wheel', x: FERRIS.x, z: FERRIS.z + 14 }, { t: 'Kids', x: (KIDS.x0 + KIDS.x1) / 2, z: (KIDS.z0 + KIDS.z1) / 2, min: 2.2 }, { t: 'Roller coaster', x: -130, z: 68 },
  { t: 'Station', x: COASTER.station.x, z: COASTER.station.z - 3, min: 3 }, { t: 'Restrooms', x: (RESTROOMS.x0 + RESTROOMS.x1) / 2, z: (RESTROOMS.z0 + RESTROOMS.z1) / 2, min: 2.2 },
  { t: 'Cosmos garden', x: -19, z: -14 }, { t: 'Ramhlun North', x: -2, z: RN_ROAD.z, big: true }, { t: 'Zip line', x: ZIP.x, z: ZIP.z - 5 },
]
/** A name for any spot: the area it is in, else the nearest label. */
function placeName(x: number, z: number): string {
  const a = AREA_SPOTS.find((s) => x > s.rect.x0 && x < s.rect.x1 && z > s.rect.z0 && z < s.rect.z1)
  if (a) return a.name
  let best = LABELS[0]
  for (const l of LABELS) if (Math.hypot(l.x - x, l.z - z) < Math.hypot(best.x - x, best.z - z)) best = l
  return `Near ${best.t}`
}
/** The closest spot you can stand on: inside the fest, not inside a building, never the arena. */
function standAt(x: number, z: number): { x: number; z: number } | null {
  const ok = (a: number, b: number) => inWorld(a, b) && !inArena(b) && !solidAt(a, hill(a) + 0.6, b)
  if (ok(x, z)) return { x, z }
  for (let r = 1; r <= 8; r++) for (let i = 0; i < 16; i++) {
    const a = x + Math.cos((i / 16) * Math.PI * 2) * r
    const b = z + Math.sin((i / 16) * Math.PI * 2) * r
    if (ok(a, b)) return { x: a, z: b }
  }
  return null
}

/**
 * The whole fest on the phone's full screen. Drag to look around, pinch, scroll or use the buttons to
 * zoom (it glides to the new zoom), and tap anywhere you can stand to teleport there.
 */
function MapApp() {
  const ref = useRef<HTMLCanvasElement>(null)
  const ctl = useRef<{ zoom: (f: number) => void; fit: () => void; findMe: () => void } | null>(null)
  const [pick, setPick] = useState<{ name: string; x: number; z: number } | null>(null)
  const pickRef = useRef(pick)
  pickRef.current = pick
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    // The view: the world point at the middle of the screen, and pixels per metre. `to` is where it glides.
    const v = { cx: (MAP.x0 + MAP.x1) / 2, cz: (MAP.z0 + MAP.z1) / 2, s: 1 }
    const to = { ...v }
    let W = 1
    let H = 1
    const fitScale = () => Math.min(W / (MAP.x1 - MAP.x0), H / (MAP.z1 - MAP.z0)) * 0.96
    const clampView = (o: typeof v) => {
      o.s = Math.max(fitScale() * 0.8, Math.min(14, o.s))
      o.cx = Math.max(MAP.x0, Math.min(MAP.x1, o.cx))
      o.cz = Math.max(MAP.z0, Math.min(MAP.z1, o.cz))
    }
    const size = () => {
      const r = c.getBoundingClientRect()
      const first = W === 1
      W = Math.max(1, r.width)
      H = Math.max(1, r.height)
      c.width = Math.round(W * devicePixelRatio)
      c.height = Math.round(H * devicePixelRatio)
      if (first) { v.s = to.s = fitScale() }
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(c)
    const SX = (x: number) => (x - v.cx) * v.s + W / 2
    const SZ = (z: number) => (z - v.cz) * v.s + H / 2
    const worldAt = (px: number, py: number) => ({ x: (px - W / 2) / v.s + v.cx, z: (py - H / 2) / v.s + v.cz })
    const box = (x0: number, z0: number, x1: number, z1: number, f: string, r = 1.3) => { g.fillStyle = f; g.beginPath(); g.roundRect(SX(x0), SZ(z0), (x1 - x0) * v.s, (z1 - z0) * v.s, Math.min(r * v.s, 40)); g.fill() }
    const disc = (x: number, z: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(SX(x), SZ(z), r, 0, 7); g.fill() }
    const draw = () => {
      g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
      g.fillStyle = '#0c2a23'
      g.fillRect(0, 0, W, H)
      box(GROUND.x0, GROUND.z0, GROUND.x1, GROUND.z1, '#17463b', 6)
      box(BACKYARD.x0, BACKYARD.z0, BACKYARD.x1, BACKYARD.z1 + 1, '#1d4a3c', 2)
      box(RN.x0, RN.z0, RN.x1, RN.z1, '#1d4a3c', 0)
      box(RN.x0, RN_ROAD.z - RN_ROAD.half, RN.x1, RN_ROAD.z + RN_ROAD.half, '#5a606b', 0)
      for (const l of RN_LANES) box(l.x0, RN_ROAD.z, l.x1, BACKYARD.z0, '#5a606b', 0)
      for (const st of RN_STORES) box(st.x - st.w / 2 + 0.2, st.z - 3.9, st.x + st.w / 2 - 0.2, st.z + 3.9, '#d8a08a', 0.6)
      box(RESTROOMS.x0, RESTROOMS.z0, RESTROOMS.x1, RESTROOMS.z1, '#3f6fd8')
      for (const f of COSMOS) box(f.x0, f.z0, f.x1, f.z1, '#c86f9c')
      box(PIT.x0, PIT.z0, PIT.x1, PIT.z1, '#23604f', 2)
      box(-STAGE.x, STAGE.back, STAGE.x, STAGE.front, '#c83313')
      box(-CATWALK.x, STAGE.front, CATWALK.x, RAMP.z1, '#c83313', 0.6)
      box(PHOTO.x0, PHOTO.z0, PHOTO.x1, PHOTO.z1, '#2f7a66')
      box(ARCADE.x0, ARCADE.z0, ARCADE.x1, ARCADE.z1, '#4a3a8a')
      for (const st of STALLS) box(st.x - 2.6, st.z - 2.6, st.x + 2.6, st.z + 2.6, '#f6ead2')
      for (const b of BOOTHS) box(b.x - 2, b.z - 2, b.x + 2, b.z + 2, '#f2bf2f')
      box(CAFE.x - 2.6, CAFE.z - 2.6, CAFE.x + 2.6, CAFE.z + 2.6, '#c9772f')
      disc(TREE.x, TREE.z, 5.7 * v.s, '#4fc06a')
      box(PARK.x0, PARK.z0, PARK.x1, PARK.z1, '#0f3a30', 0)
      g.strokeStyle = '#a8a294'; g.lineWidth = PATH_W * v.s; g.lineCap = 'round'
      for (const line of PATHS) { g.beginPath(); line.forEach(([x, z], i) => (i ? g.lineTo(SX(x), SZ(z)) : g.moveTo(SX(x), SZ(z)))); g.stroke() }
      for (const cl of CLEARINGS) disc(cl.x, cl.z, cl.r * v.s, '#2c6a55')
      box(CARNIVAL.x0, CARNIVAL.z0, CARNIVAL.x1, CARNIVAL.z1, '#3a2a4a', 0)
      for (const b of GAME_BOOTHS) box(b.x - 3.6, b.z - 2.6, b.x + 3.6, b.z + 2.6, '#ff5d8f')
      box(SHOPS.x0, SHOPS.z0, SHOPS.x1, SHOPS.z1, '#c8417a')
      box(KIDS.x0, KIDS.z0, KIDS.x1, KIDS.z1, '#2f8f5f')
      g.strokeStyle = '#8a3b6b'; g.lineWidth = Math.max(2, 1.7 * v.s)
      g.beginPath(); g.moveTo(SX(FERRIS.x), SZ(FERRIS.z - FERRIS.r)); g.lineTo(SX(FERRIS.x), SZ(FERRIS.z + FERRIS.r)); g.stroke()
      box(-153.5, 58.4, -106, 79.5, '#2c4f7a')
      g.strokeStyle = '#c98bff'; g.lineWidth = 2; g.setLineDash([6, 5])
      for (const l of ZIP.lines) { g.beginPath(); g.moveTo(SX(ZIP.x), SZ(ZIP.z)); g.lineTo(SX(l.x), SZ(l.z)); g.stroke() }
      g.setLineDash([])
      // Labels stay the same size whatever the zoom; the small ones wait until you zoom in
      g.textAlign = 'center'; g.textBaseline = 'middle'
      for (const l of LABELS) {
        if (l.min && v.s < l.min) continue
        g.font = `${l.big ? 700 : 600} ${l.big ? 13 : 11}px "Inter Variable", sans-serif`
        g.lineWidth = 3; g.strokeStyle = '#0b211bcc'; g.strokeText(l.t, SX(l.x), SZ(l.z)); g.fillStyle = '#f6f5f5'; g.fillText(l.t, SX(l.x), SZ(l.z))
      }
      const s = get()
      for (const e of ents.values()) {
        if (inArena(e.pos.z)) continue
        const tag = s.players[e.id]?.tag
        disc(e.pos.x, e.pos.z, 2.6, tag && isContact(s, tag) ? hueOf(tag) : '#bfe6d8')
      }
      for (const j of jobPins(s)) {
        disc(j.x, j.z, 10, `${j.c}55`); disc(j.x, j.z, 5.5, j.c)
        g.font = '700 12px "Inter Variable", sans-serif'
        g.lineWidth = 3; g.strokeStyle = '#0b211bcc'; g.strokeText(j.t, SX(j.x), SZ(j.z) - 15); g.fillStyle = j.c; g.fillText(j.t, SX(j.x), SZ(j.z) - 15)
      }
      const p = pickRef.current
      if (p) { disc(p.x, p.z, 9, '#f2bf2f55'); disc(p.x, p.z, 4.5, '#f2bf2f') }
      disc(me.pos.x, me.pos.z, 7, '#ffffff')
      disc(me.pos.x, me.pos.z, 4.5, '#c83313')
    }
    let raf = 0
    const loop = () => {
      // Glide towards the target view, so zooming is smooth
      const k = 0.22
      v.s += (to.s - v.s) * k; v.cx += (to.cx - v.cx) * k; v.cz += (to.cz - v.cz) * k
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    /** Zoom by `f` around a screen point, keeping the world under it in place. */
    const zoomAt = (px: number, py: number, f: number, now = false) => {
      const w = { x: (px - W / 2) / to.s + to.cx, z: (py - H / 2) / to.s + to.cz }
      to.s *= f
      clampView(to)
      to.cx = w.x - (px - W / 2) / to.s
      to.cz = w.z - (py - H / 2) / to.s
      clampView(to)
      if (now) Object.assign(v, to)
    }
    ctl.current = {
      zoom: (f) => zoomAt(W / 2, H / 2, f),
      fit: () => { to.s = fitScale(); to.cx = (MAP.x0 + MAP.x1) / 2; to.cz = (MAP.z0 + MAP.z1) / 2 },
      findMe: () => { to.cx = me.pos.x; to.cz = me.pos.z; to.s = Math.max(to.s, 4); clampView(to) },
    }
    const at = (e: { clientX: number; clientY: number }) => { const r = c.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); const { px, py } = at(e); zoomAt(px, py, Math.exp(-e.deltaY * 0.0022)) }
    c.addEventListener('wheel', wheel, { passive: false })
    const pointers = new Map<number, { px: number; py: number }>()
    let moved = 0
    let pinch = 0
    const downAt = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, at(e))
      if (pointers.size === 1) moved = 0
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.px - b.px, a.py - b.py) }
    }
    const moveAt = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId)
      if (!last) return
      const now = at(e)
      pointers.set(e.pointerId, now)
      if (pointers.size === 1) {
        // Dragging moves the map right away, no glide
        to.cx -= (now.px - last.px) / to.s; to.cz -= (now.py - last.py) / to.s
        clampView(to)
        v.cx = to.cx; v.cz = to.cz
        moved += Math.hypot(now.px - last.px, now.py - last.py)
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.px - b.px, a.py - b.py)
        if (pinch) zoomAt((a.px + b.px) / 2, (a.py + b.py) / 2, d / pinch, true)
        pinch = d
        moved = 99
      }
    }
    const upAt = (e: PointerEvent) => {
      const was = pointers.size
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinch = 0
      if (was !== 1 || moved > 6) return
      const { px, py } = at(e)
      const w = worldAt(px, py)
      // Ramhlun North is walked into from the back yard: a tap on it from elsewhere takes you to its gate of light
      if (w.z < RN.z1 && me.pos.z > RN.z1) return setPick({ name: 'Ramhlun North', x: RN_ARCHES[0].x, z: RN_ARCHES[0].z + 3.4 })
      const spot = standAt(w.x, w.z)
      if (!spot) { setPick(null); return toast('You cannot go there. Tap somewhere inside the fest.') }
      setPick({ name: placeName(spot.x, spot.z), ...spot })
    }
    c.addEventListener('pointerdown', downAt)
    c.addEventListener('pointermove', moveAt)
    c.addEventListener('pointerup', upAt)
    c.addEventListener('pointercancel', upAt)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      ctl.current = null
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
    if (mustRide()) return setPick(null)
    hopOff()
    follow(null)
    me.pos.set(pick.x, hill(pick.x), pick.z)
    set({ phone: null })
    toast(`Teleported to ${pick.name}`)
  }
  return (
    <>
      <Bar title="Map" />
      <div className="map-wrap">
        <canvas ref={ref} className="map" aria-label="Map of the fest. Tap a spot to teleport." />
        <div className="map-tools" role="group" aria-label="Map controls">
          <button className="map-btn" aria-label="Zoom in" onClick={() => ctl.current?.zoom(1.6)}>+</button>
          <button className="map-btn" aria-label="Zoom out" onClick={() => ctl.current?.zoom(1 / 1.6)}>−</button>
          <button className="map-btn" aria-label="Show where I am" onClick={() => ctl.current?.findMe()}><Icon n="user" size={18} /></button>
          <button className="map-btn" aria-label="Show the whole fest" onClick={() => ctl.current?.fit()}><Icon n="map" size={18} /></button>
        </div>
        {pick ? (
          <div className="map-go" role="dialog" aria-label="Teleport">
            <span>{pick.name}</span>
            <button className="btn primary" onClick={go}>Teleport</button>
            <button className="btn icon" aria-label="Cancel" onClick={() => setPick(null)}><Icon n="close" /></button>
          </div>
        ) : <p className="map-hint">Tap anywhere to teleport. Pinch or scroll to zoom.</p>}
      </div>
    </>
  )
}

function Pick<T extends string>({ label, all, now, pick, name, tour }: { label: string; all: readonly T[]; now: T; pick: (v: T) => void; name: (v: T) => string; tour?: string }) {
  return <><span className="label">{label}</span><div className="seg" data-tour={tour}>{all.map((v) => <button key={v} aria-pressed={v === now} onClick={() => pick(v)}>{name(v)}</button>)}</div></>
}
/**
 * For players whose browser still holds the stage sound back. The tap itself turns the sound on, as
 * browsers only allow sound from a tap, and the line under it says how the sound is doing.
 */
function StageSoundButton() {
  const [state, setState] = useState(stageSound)
  useEffect(() => {
    const t = setInterval(() => setState(stageSound()), 1000)
    return () => clearInterval(t)
  }, [])
  const turnOn = () => {
    // A slider at 0 would make the button look broken, so bring it back up too
    if (get().volume === 0) { set({ volume: 80 }); setMaster(80); saveLocal('volume', 80) }
    if (get().stageVolume === 0) { set({ stageVolume: 80 }); setStageVolume(80); saveLocal('stageVolume', 80) }
    turnOnStageSound()
    setTimeout(() => setState(stageSound()), 600)
  }
  return (
    <>
      <button className={state === 'on' ? 'btn' : 'btn primary'} data-sound onClick={turnOn}><Icon n="music" size={18} />{state === 'on' ? 'Stage sound is on' : 'Turn on stage sound'}</button>
      <p className="hint">{state === 'on' ? 'Walk up to the stage to hear it. Tap again if you still hear nothing.' : state === 'blocked' ? 'Your browser is holding the stage sound back. Tap the button to let it play.' : 'Nothing is playing on the stage screen right now. Tap to start it.'}</p>
    </>
  )
}
function Settings() {
  const volume = useStore((s) => s.volume)
  const stageVolume = useStore((s) => s.stageVolume)
  const mouseSpeed = useStore((s) => s.mouseSpeed)
  const touch = useStore((s) => s.touch)
  const level = useStore((s) => s.level)
  const quality = useStore((s) => s.quality)
  const ui = useStore((s) => s.ui)
  const login = useStore((s) => s.login)
  const blocked = useStore((s) => s.blocked)
  const players = useStore((s) => s.players)
  const names = useStore((s) => s.names)
  const colorContacts = useStore((s) => s.colorContacts)
  const popups = useStore((s) => s.popups)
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
        <label className="toggle"><span><b>Pop-up notifications</b><small>Announcement banners and alerts like new snaps, hearts and messages. Off, announcements still show in chat.</small></span><input type="checkbox" checked={popups} onChange={(e) => setPopups(e.target.checked)} /></label>
        <label className="field"><span>Volume {volume}%</span>
          <input type="range" min={0} max={100} value={volume} onChange={(e) => { const v = Number(e.target.value); set({ volume: v }); setMaster(v); saveLocal('volume', v) }} />
        </label>
        <label className="field"><span>Stage sound {stageVolume}%</span>
          <input type="range" min={0} max={100} value={stageVolume} onChange={(e) => { const v = Number(e.target.value); set({ stageVolume: v }); setStageVolume(v); saveLocal('stageVolume', v) }} />
        </label>
        <StageSoundButton />
        {!touch && <label className="field"><span>Mouse sensitivity {mouseSpeed}%</span>
          <input type="range" min={20} max={300} step={10} value={mouseSpeed} onChange={(e) => { const v = Number(e.target.value); set({ mouseSpeed: v }); saveLocal('mouseSpeed', v) }} />
        </label>}
        <Pick label="Size of buttons and text" all={Object.keys(UI_SIZES) as UiSize[]} now={ui} pick={(v) => { set({ ui: v }); saveLocal('ui2', v) }} name={(v) => (v === 'xsmall' ? 'Extra small' : v[0].toUpperCase() + v.slice(1))} />
        <Pick label="Graphics" tour="graphics" all={['auto', ...LEVELS] as Level[]} now={level} pick={(v) => { set({ level: v, quality: v === 'auto' ? autoLevel() : v }); saveLocal('level', v) }} name={(v) => (v === 'auto' ? 'Auto' : GFX[v].name)} />
        <p className="hint">{level === 'auto' ? `Picked for this device: ${GFX[quality].name}. It steps down by itself if the picture gets choppy.` : level === 'super' ? 'Everything on. For strong computers and phones.' : level === 'low' ? 'For older phones. Simple shapes and lighting, no haze, smaller pictures on signs, and fewer people in full detail.' : 'Auto picks this for you.'}</p>
        <button className="btn" onClick={() => set({ editing: true, phone: null })}><Icon n="hanger" size={18} />Edit avatar</button>
        <button className="btn" onClick={() => { set({ phone: null }); startTour() }}><Icon n="eye" size={18} />Show the tour again</button>
        <button className="btn" onClick={() => set({ modal: { k: 'account' }, phone: null })}><Icon n="user" size={18} />{login ? 'Your account' : 'Create ID or sign in'}</button>
        {/* Only on a device that has signed in to Admin once (the /admin page sets this) */}
        {loadLocal('admin', false) && <button className="btn" onClick={() => go('admin')}>Admin</button>}
        {blocked.length > 0 && <><span className="label">Blocked players</span><div className="chips">{blocked.map((id) => <button key={id} onClick={() => set({ blocked: blocked.filter((b) => b !== id) })}>Unblock {players[id]?.name ?? 'player'}</button>)}</div></>}
      </div>
    </>
  )
}
