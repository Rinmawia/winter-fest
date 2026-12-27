import { openStore } from '../lib/jobs.ts'
import { ZONE_NAMES } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { myEmotes, playEmote, toggleLight, waveLight } from '../lib/actions.ts'
import { loadLocal } from '../lib/cookies.ts'
import { useFeed } from '../lib/feed.ts'
import { newSnap, type PhoneApp, get, set, useStore } from '../lib/store.ts'
import { Messages } from './Messages.tsx'
import { InventoryApp } from './Inventory.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Camera, Snaps } from './Snap.tsx'
import { ContactsApp, PetsApp } from './Fun.tsx'
import { ArmsApp } from './Arms.tsx'
import { Booth } from './Booth.tsx'
import { GalleryApp } from './Gallery.tsx'
import { DroneApp } from './DroneApp.tsx'
import { MapApp, TaxiApp, WorkApp } from './Jobs.tsx'
import { MusicApp } from './Music.tsx'
import { SpeakerApp } from './Speaker.tsx'
import { openPlanted } from '../lib/speakers.ts'
import { WeatherApp, WeatherLine } from './WeatherApp.tsx'
import { SettingsApp } from './Settings.tsx'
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
    <>
    {/* A tap anywhere outside the phone puts it away */}
    <div className="phone-scrim" aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); go(null) }} />
    <section className="phone" aria-label="Phone">
      <button className="icon-btn phone-close" aria-label="Close phone" onClick={() => go(null)}><Icon n="close" /></button>
      <div className={`phone-screen on-${app}`}>
        <StatusBar />
        {app === 'home' ? <Home /> : app === 'taxi' ? <TaxiApp Bar={Bar} /> : app === 'work' ? <WorkApp Bar={Bar} /> : app === 'drone' ? <DroneApp Bar={Bar} /> : app === 'snaps' ? <Snaps /> : app === 'bag' ? <InventoryApp Bar={Bar} /> : app === 'poses' ? <Poses /> : app === 'messages' ? <Messages Bar={Bar} /> : app === 'map' ? <MapApp Bar={Bar} /> : app === 'contacts' ? <ContactsApp Bar={Bar} /> : app === 'pets' ? <PetsApp Bar={Bar} /> : app === 'arms' ? <ArmsApp Bar={Bar} /> : app === 'gallery' ? <GalleryApp Bar={Bar} /> : app === 'music' ? <MusicApp Bar={Bar} /> : app === 'speaker' ? <SpeakerApp key="speaker" kind="speaker" Bar={Bar} /> : app === 'projector' ? <SpeakerApp key="projector" kind="projector" Bar={Bar} /> : app === 'weather' ? <WeatherApp Bar={Bar} /> : <SettingsApp Bar={Bar} />}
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
  map: ['#4fc3f7', '#1e6fd9'], sky: ['#ffb84d', '#ff5d8f'], coin: ['#ffe066', '#f29f05'], shop: ['#ff8a65', '#e0402a'],
  contacts: ['#64e0b4', '#16967a'], hanger: ['#ff8fc8', '#c2337a'], paw: ['#ffcf7a', '#d9822b'], user: ['#9fb4ff', '#4b5fd1'], gear: ['#c9d3dc', '#6b7a88'],
  bag: ['#ffd36e', '#c7841a'], smile: ['#ffe27a', '#ff9f43'], bolt: ['#ffef7a', '#ff7a2f'], shield: ['#ff7a7a', '#a8233a'], camera: ['#7d8bff', '#3341c9'],
  snaps: ['#ff7ab6', '#ff9f43'], chat: ['#6ff0a3', '#18a65a'], torch: ['#fff3b0', '#e0b52b'], gallery: ['#80e0ff', '#a05cff'], booth: ['#ff9ad5', '#7f5cff'], taxi: ['#5ff0b0', '#12806a'], helmet: ['#ffdf4d', '#e59a00'], drone: ['#8fe3ff', '#2f5bd8'], weather: ['#7cc7ff', '#2a6fd6'], speaker: ['#ffa066', '#d9431f'], projector: ['#8ff3ff', '#3f4fd8'],
}
function App({ n, label, badge, onClick, on, off, k }: { off?: boolean; n: IconName; label: string; badge?: number; on?: boolean; onClick: () => void; k?: string }) {
  const [a, z] = TINT[n] ?? ['#f6f5f540', '#f6f5f51a']
  const touch = useStore((s) => s.touch)
  return <button className={off ? 'app off' : 'app'} data-tour={label} aria-label={off ? `${label}, closed` : undefined} aria-pressed={on} onClick={onClick} title={k && !touch ? `${label} (${k})` : undefined}><i style={{ '--a': a, '--z': z } as React.CSSProperties}><Icon n={n} size={26} />{badge ? <em>{badge}</em> : null}{k && !touch && <kbd className="k">{k}</kbd>}</i><span>{label}</span></button>
}

function Home() {
  const unread = useStore((s) => s.unreadDm)
  const snapNews = useStore((s) => s.freshReplies.length + s.snaps.filter((x) => newSnap(x, s.seenSnaps)).length)
  const fresh = useFeed((s) => s.unread) + snapNews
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
        <p>{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}<WeatherLine /></p>
        <time>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false })}</time>
      </div>
      <button className="widget" onClick={() => go('map')}><span><b>{ZONE_NAMES[zone]}</b><small>{online === 1 ? 'Just you here' : `${online} people at the fest`}</small></span><Icon n="map" /></button>
      <div className="apps">
        <App n="map" label="Map" k="M" onClick={() => go('map')} />
        <App n="sky" label="Super chat" onClick={() => set({ phone: null, modal: { k: 'super' } })} />
        <App n="coin" label="Coins" onClick={() => set({ phone: null, modal: { k: 'coins' } })} />
        <App n="hanger" label="Avatar" k="V" onClick={() => set({ phone: null, editing: true })} />
        <App n="taxi" label="Taxi & food" badge={job?.role === 'customer' || toRate ? 1 : 0} onClick={() => go('taxi')} />
        {signed && <App n="helmet" label="Hnaruak" badge={job?.role === 'rider' ? 1 : offers} onClick={() => go('work')} />}
        <App n="shop" label="Store" off={zone === 'tlang' || zone === 'river'} onClick={() => openStore(zone === 'tlang' ? 'camping' : zone === 'river' ? 'river' : 'free')} />
        <App n="contacts" label="Contacts" k="K" onClick={() => go('contacts')} />
        <App n="paw" label="Pets" onClick={() => go('pets')} />
        <App n="rifle" label="Weapons" onClick={() => go('arms')} />
        <App n="user" label="Account" onClick={() => set({ phone: null, modal: { k: 'account' } })} />
        <App n="gear" label="Settings" onClick={() => set({ phone: 'settings', settings: null })} />
        <App n="bag" label="Inventory" k="B" onClick={() => go('bag')} />
        <App n="gallery" label="Gallery" onClick={() => go('gallery')} />
        <App n="drone" label="Drone" onClick={() => go('drone')} />
        <App n="weather" label="Weather" onClick={() => go('weather')} />
        <App n="music" label="Music" onClick={() => go('music')} />
        <App n="speaker" label="Speaker" onClick={() => openPlanted('speaker', null)} />
        <App n="projector" label="Projector" onClick={() => openPlanted('projector', null)} />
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
function Bar({ title, children, back }: { title: string; children?: React.ReactNode; back?: () => void }) {
  return <header className="phone-bar"><button aria-label="Back" onClick={back ?? (() => go('home'))}><Icon n="back" /></button><h2>{title}</h2>{children}</header>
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
