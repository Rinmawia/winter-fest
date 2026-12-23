import { STATUS_MAX, ZONE_NAMES, hill, teamOf } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { myEmotes, follow, hopOff, playEmote, toggleLight, waveLight } from '../lib/actions.ts'
import { setMaster, setStageVolume } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { me } from '../lib/runtime.ts'
import { usePeople } from './people.tsx'
import { autoLevel } from '../lib/crash.ts'
import { GFX, LEVELS, type Level } from '../lib/gfx.ts'
import { type PhoneApp, UI_SIZES, type UiSize, get, set, setPopups, toast, useStore } from '../lib/store.ts'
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
import { FestMap, type Spot, standAt } from './FestMap.tsx'
import { TaxiApp, WorkApp } from './Jobs.tsx'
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
function Bar({ title, children, back }: { title: string; children?: React.ReactNode; back?: () => void }) {
  return <header className="phone-bar"><button aria-label="Back" onClick={back ?? (() => go('home'))}><Icon n="back" /></button><h2>{title}</h2>{children}</header>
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

/** The whole fest on the phone's full screen: tap anywhere you can stand to teleport there. */
function MapApp() {
  const go = (pick: Spot) => {
    const s = get()
    if (teamOf(s.war, s.myId) >= 0) return toast('You are in a match. Finish it first.')
    if (mustRide()) return
    hopOff()
    follow(null)
    me.pos.set(pick.x, hill(pick.x), pick.z)
    set({ phone: null })
    toast(`Teleported to ${pick.name}`)
  }
  return (
    <>
      <Bar title="Map" />
      <FestMap label="Map of the fest. Tap a spot to teleport." hint="Tap anywhere to teleport. Pinch or scroll to zoom." find={standAt}>{(pick, clear) => (
        <div className="map-go" role="dialog" aria-label="Teleport">
          <span>{pick.name}</span>
          <button className="btn primary" onClick={() => { go(pick); clear() }}>Teleport</button>
          <button className="btn icon" aria-label="Cancel" onClick={clear}><Icon n="close" /></button>
        </div>
      )}</FestMap>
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
