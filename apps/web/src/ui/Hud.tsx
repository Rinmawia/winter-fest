import { DroneMini } from './DroneHud.tsx'
import { isBucket, isPot, REELS, AFK_MS, ARENA_MAPS, Anim, ITEMS, TEAMS, WAR, ZONE_NAMES, SIDE_NAMES, mvpOf, seatOf, teamOf, POD_SIZES } from '@winter-fest/shared'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DANCE_MOVES, askKiss, endKiss, inKiss, canTurn, leanOn, pointing, turning, myEmotes, aiming, gunNow, inMatch, scoped, equip, follow, letGo, playEmote, waveLight } from '../lib/actions.ts'
import { EXIT_ASK_MS, EXIT_RIDES, askExit, emergencyExit, exitAsk, seat } from '../lib/fun.ts'
import { openStore } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { kiteSelfie, reelKite, stopKite } from '../lib/kite.ts'
import { FetchPill, FetchPull } from './Fetch.tsx'
import { joinFromAfar } from '../lib/pods.ts'
import { useBiz } from '../lib/biz.ts'
import { cam, marks, me, serverNow } from '../lib/runtime.ts'
import { bareHint, collect, get, isBare, set, setBare, setPopups, useStore, toggleFpv, toggleMouseLook } from '../lib/store.ts'
import { blip } from '../lib/audio.ts'
import { turnOnStageSound } from '../scene/MainScreen.tsx'
import { Chat, TouchChat } from './Chat.tsx'
import { GiftAsks } from './Inventory.tsx'
import { Face } from './Face.tsx'
import { MagicDock, Spelled } from './Spells.tsx'
import { FloorBar } from './Floor.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { PhoneButton, ScopeButton, TouchControls } from './Joysticks.tsx'
import { Phone } from './Phone.tsx'
import { WarInvites, WarLobby } from './WarLobby.tsx'
import { SpeakerAsks, SpeakerSound } from './Speaker.tsx'
import { Bag, useCarried } from './Bag.tsx'
import { bedKind, dozeOff, inBed, lookWithin, placeMove, rest, sitting, turnMove } from '../lib/camp.ts'
import { rectOf } from '../lib/rect.ts'
import { NearBar } from './Camp.tsx'
import { JobCards, JobPill, WayPill } from './Jobs.tsx'
import { CatchCard, DivePill, RiverPill } from './River.tsx'
import { InvAsks } from './InvadersGame.tsx'
import { ArmButton, ArmsBar, GunDock } from './Arms.tsx'

export function Toasts() {
  const all = useStore((s) => s.toasts)
  const bare = useStore((s) => isBare(s) && s.phase === 'play' && !s.drone && !s.editing && !s.modal)
  // With the buttons hidden, only the note on how to bring them back
  const toasts = bare ? all.filter((t) => t.text === bareHint()) : all
  return <div className="toasts" role="status">{toasts.map((t) => <p key={t.key} className={t.quiet ? 'quiet' : undefined}>{t.text}</p>)}</div>
}

/** A tap outside the bag, the players list or the emotes puts them away. Their own buttons still toggle them. */
const KEEP = '.bag, .roster, .emotes, [data-tour="bag"], [data-tour="emotes"], [data-tour="players"], .sheet, .scrim, .phone, [role="alertdialog"], .tour-card'
function useTapOutside() {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const s = get()
      if (!s.bag && !s.roster && !s.emotes) return
      const t = e.target as Element | null
      if (t?.closest?.(KEEP)) return
      set({ bag: false, roster: false, emotes: false })
    }
    addEventListener('pointerdown', down, true)
    return () => removeEventListener('pointerdown', down, true)
  }, [])
}

/**
 * On a narrow phone the chat sits under the place name, beside the menu buttons that wrapped
 * to a second row. Their count and size change (UI size, daily gift, war), so this measures them:
 * the chat narrows to fit beside them, or drops below them when that would leave it too thin.
 */
function useChatBesideMenu() {
  useLayoutEffect(() => {
    const fit = () => {
      const left = document.querySelector<HTMLElement>('.hud .top-left')
      const menu = document.querySelector<HTMLElement>('.hud .top-right')
      const row = left?.querySelector<HTMLElement>('.top-row')
      if (!left || !menu || !row) return
      left.style.top = left.style.width = row.style.top = ''
      if (getComputedStyle(row).position !== 'absolute') return
      const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1
      const kids = [...menu.children].map((k) => rectOf(k)).filter((r) => r.width)
      if (!kids.length) return
      const first = Math.min(...kids.map((r) => r.top))
      // Anything starting below the first row's buttons wrapped (the fps text sits inside the first row)
      const firstBottom = Math.max(...kids.filter((r) => r.top < first + 4).map((r) => r.bottom))
      const wrapped = kids.filter((r) => r.top >= firstBottom - 2)
      const box = rectOf(left)
      if (!wrapped.length) return
      const room = Math.min(...wrapped.map((r) => r.left)) - box.left - 10
      if (room >= Math.min(box.width, 230 * ui)) left.style.width = `${Math.min(box.width, room) / ui}px`
      else {
        // The place name stays where it was
        const was = parseFloat(getComputedStyle(left).top)
        const top = (Math.max(...wrapped.map((r) => r.bottom)) + 10) / ui
        row.style.top = `${parseFloat(getComputedStyle(row).top) - (top - was)}px`
        left.style.top = `${top}px`
      }
    }
    fit()
    const menu = document.querySelector('.hud .top-right')
    const ro = new ResizeObserver(fit)
    if (menu) for (const k of [menu, ...menu.children]) ro.observe(k)
    window.addEventListener('resize', fit)
    return () => { ro.disconnect(); window.removeEventListener('resize', fit) }
  })
}

export function Hud() {
  useTapOutside()
  useChatBesideMenu()
  const touch = useStore((s) => s.touch)
  const photo = useStore((s) => s.phone === 'camera' || s.phone === 'edit' || s.phone === 'booth')
  const phone = useStore((s) => s.phone)
  const chatOpen = useStore((s) => s.chatOpen)
  const chatOverlay = useStore((s) => s.chatOverlay)
  const popups = useStore((s) => s.popups)
  const zone = useStore((s) => s.zone)
  const online = useStore((s) => s.online)
  const bag = useStore((s) => s.bag)
  const needsTap = useStore((s) => s.needsTap)
  const coins = useStore((s) => s.coins)
  const daily = useStore((s) => s.daily)
  const emotes = useStore((s) => s.emotes)
  const roster = useStore((s) => s.roster)
  const mouseLook = useStore((s) => s.mouseLook)
  const owned = useStore((s) => s.owned)
  const legend = useStore((s) => s.players[s.myId]?.look.legend)
  const setEmotes = (v: boolean) => set({ emotes: v })
  const war = useStore(inMatch)
  const bare = useStore(isBare)
  const droneMini = useStore((s) => s.droneMini)
  return (
    // Hidden by the stylesheet, so everything keeps running and the stick still works under the finger
    <div className={`hud${bare ? ' bare' : ''}${touch ? ' touch' : ''}${photo ? ' photo' : ''}`}>
      {!photo && (
        <>
          <div className="top-left">
            <div className="top-row">
              {!touch && <button className="icon-btn" data-tour="chat" aria-label={chatOpen ? 'Hide chat' : 'Open chat'} title="Chat (Enter)" aria-pressed={chatOpen} onClick={() => set({ chatOpen: !chatOpen })}><Icon n="chat" /><kbd className="k">↵</kbd></button>}
              <p className="place"><b>{ZONE_NAMES[zone]}</b><span>{online} here</span></p>
            </div>
            <Chat />
          </div>
          <nav className="top-right" aria-label="Menu">
            <Fps />
            {!touch && !war && <button className="icon-btn" data-tour="bag" aria-label="Bag" title="Bag (B)" aria-pressed={!!bag} onClick={() => set({ bag: !bag, phone: null })}><Icon n="bag" /><kbd className="k">B</kbd></button>}
            {!touch && !war && <button className="icon-btn" data-tour="emotes" aria-label="Emotes" title="Emotes (G)" aria-pressed={emotes} onClick={() => setEmotes(!emotes)}><Icon n="smile" /><kbd className="k">G</kbd></button>}
            {/* A mouse click gives the keyboard back at once, so Space jumps instead of pressing this again */}
            {!touch && !war && <button className="icon-btn" aria-label="Mouse look" title={mouseLook ? 'Mouse look on (U)' : 'Mouse look off (U)'} aria-pressed={mouseLook} onClick={(e) => { toggleMouseLook(); if (e.detail) e.currentTarget.blur() }}><Icon n={mouseLook ? 'mouse' : 'mouseOff'} /><kbd className="k">U</kbd></button>}
            {!touch && <button className="icon-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (H)" onClick={() => set({ modal: { k: 'keys' } })}><kbd>?</kbd></button>}
            {touch && <button className="icon-btn" aria-label={chatOverlay ? 'Hide chat overlay' : 'Show chat overlay'} title={chatOverlay ? 'Hide chat overlay' : 'Show chat overlay'} aria-pressed={chatOverlay} onClick={() => set({ chatOverlay: !chatOverlay })}><Icon n="chat" /></button>}
            {touch && <button className="icon-btn" aria-label={popups ? 'Turn off pop-up notifications' : 'Turn on pop-up notifications'} title={popups ? 'Pop-ups on' : 'Pop-ups off'} aria-pressed={popups} onClick={() => setPopups(!popups)}><Icon n={popups ? 'bell' : 'bellOff'} /></button>}
            {!war && <ViewMenu touch={touch} />}
            <button className="icon-btn sky" aria-label="Super chat" title="Super chat" onClick={() => set({ modal: { k: 'super' } })}><Icon n="sky" /></button>
            {daily && <button className="icon-btn gift" aria-label="Daily coins" title="Daily coins" onClick={() => set({ modal: { k: 'daily' } })}><Icon n="give" /></button>}
            <button className="icon-btn" data-tour="players" aria-label="Players" title={touch ? 'Players' : 'Players (Tab)'} aria-pressed={roster} onClick={() => set({ roster: !roster })}><Icon n="users" />{!touch && <kbd className="k">Tab</kbd>}</button>
            <PlayerMenu coins={coins} />
            {roster && <Roster />}
            {emotes && !touch && <div className="emotes panel">{myEmotes(owned, legend).map(({ label, code, ms }) => <button key={label} className="btn" onClick={() => { playEmote(code, ms); setEmotes(false) }}>{label}</button>)}<button className="btn flash" onClick={() => { waveLight(); setEmotes(false) }}>Wave phone flash</button><button className="btn primary" onClick={() => openStore('emotes')}>More emotes</button></div>}
          </nav>
        </>
      )}
      {droneMini && !photo && !bare && <DroneMini />}
      <FetchPull />
      <PromptTag touch={touch} />
      <RideSeat />
      {!photo && <FloorBar />}
      <MagicDock />
      <Spelled />
      <Announce />
      <WarHud />
      <Splats />
      <Crosshair />
      <ArmsHud />
      {touch && <GunDock />}
      {touch ? <TouchControls /> : !phone && <div className="desk-phone"><ScopeButton /><ArmButton /><PhoneButton /></div>}
      {touch && emotes && !photo && <div className="emotes panel touch-emotes">{myEmotes(owned, legend).map(({ label, code, ms }) => <button key={label} className="btn" onClick={() => { playEmote(code, ms); setEmotes(false) }}>{label}</button>)}<button className="btn flash" onClick={() => { waveLight(); setEmotes(false) }}>Wave phone flash</button><button className="btn primary" onClick={() => openStore('emotes')}>More emotes</button></div>}
      {touch && !photo && <TouchChat />}
      {!photo && <Bottom touch={touch} />}
      {!photo && <CatchCard />}
      <Asks />
      {!needsTap && !photo && <SpeakerSound />}
      {needsTap && !photo && <button className="btn primary tap-sound" data-sound onClick={turnOnStageSound}>Turn on stage sound</button>}
      {bag && <Bag />}
      <Phone />
      <Connection />
    </div>
  )
}

/** Opens up with each shot, and shows a cross when one lands on somebody. */
function Crosshair() {
  const on = useStore(aiming)
  const scope = useStore(scoped)
  const power = useRef<HTMLSpanElement>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const now = performance.now()
      // Looser guns show a wider cross, so you can see how far a shot may wander
      const loose = (gunNow()?.loose ?? 0.5) * (scoped() ? 0.3 : 1)
      ref.current!.style.setProperty('--gap', `${3 + loose * 6 + 7 * Math.max(0, 1 - (now - me.pose.shot) / 180)}px`)
      ref.current!.classList.toggle('hit', now - marks.hit < 170)
      if (power.current) power.current.textContent = `${cam.zoom.toFixed(1)}x`
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [on])
  return on ? <>{scope && <div className="scope" aria-hidden="true"><i /><i /><span ref={power} /></div>}<div ref={ref} className={scope ? 'crosshair in-scope' : 'crosshair'} aria-hidden="true"><i /><i /><i /><i /><b /></div></> : null
}
/** The match: score, clock and your health. Waiting in line it is only a small note. */
function WarHud() {
  const war = useStore((s) => s.war)
  const myId = useStore((s) => s.myId)
  const health = useStore((s) => s.health)
  const players = useStore((s) => s.players)
  const [, tick] = useState(0)
  const team = teamOf(war, myId)
  const seated = seatOf(war, myId) !== null
  const live = team >= 0 || seated
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [live])
  if (!live) return null
  if (team < 0) return <WarLobby />
  const left = Math.max(0, Math.ceil((war.at - serverNow()) / 1000))
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const [a, b] = war.score
  const mvp = mvpOf(war)
  const out = war.out.includes(myId)
  const up = war.teams.map((t) => t.filter((id) => !war.out.includes(id)).length)
  const pips = (n: number) => Array.from({ length: WAR.rounds }, (_, k) => <u key={k} className={k < n ? 'on' : ''} />)
  return (
    <>
      <div className="war" role="status" style={{ '--mine': TEAMS[team].color } as React.CSSProperties}>
        <div className="war-score">
          <span style={{ '--c': TEAMS[0].color } as React.CSSProperties} className={team === 0 ? 'mine' : ''}><small>{SIDE_NAMES[0]}</small><b>{a}</b><i className="pips">{pips(a)}</i></span>
          <time>{war.phase === 'over' ? 'End' : war.stage === 'fight' ? clock : `R${war.round}`}<small>Round {war.round} · {up[0]}v{up[1]}</small></time>
          <span style={{ '--c': TEAMS[1].color } as React.CSSProperties} className={team === 1 ? 'mine' : ''}><i className="pips">{pips(b)}</i><b>{b}</b><small>{SIDE_NAMES[1]}</small></span>
        </div>
        <div className="war-me">
          <small>{SIDE_NAMES[team]}</small>
          <i aria-label={`Health ${health} of ${WAR.health}`}><u style={{ width: `${(health / WAR.health) * 100}%` }} /></i>
          {war.phase === 'play' && <button onClick={() => send({ t: 'war', on: false })}>Leave</button>}
        </div>
      </div>
      {war.phase === 'play' && war.stage === 'ready' && <div className="result round-call"><small>{ARENA_MAPS[war.map]?.name}</small><b>Round {war.round}</b><span>Fight in {left}</span></div>}
      {war.phase === 'play' && war.stage === 'end' && <div className="result round-call" style={{ '--mine': war.roundWin >= 0 ? TEAMS[war.roundWin].color : undefined } as React.CSSProperties}><small>{war.roundWin < 0 ? 'Even' : war.roundWin === team ? 'Round won' : 'Round lost'}</small><b>{war.roundWin < 0 ? 'Draw round' : `${SIDE_NAMES[war.roundWin]} takes it`}</b><span>{a} : {b}</span></div>}
      {war.phase === 'play' && war.stage === 'fight' && out && <div className="result small"><b>You are out</b><span>Watching your team until the next round</span></div>}
      {war.phase === 'over' && <div className="result" style={{ '--mine': TEAMS[team].color } as React.CSSProperties}><small>{war.roundWin === team ? 'Victory' : 'Defeat'}</small><b>{SIDE_NAMES[war.roundWin] ?? 'Nobody'} wins</b><span>{Math.max(a, b)} rounds to {Math.min(a, b)}</span>{mvp && <span className="mvp">MVP: {players[mvp]?.name ?? 'someone who left'}, {war.tally[mvp]} splats</span>}</div>}
    </>
  )
}
/** In arm mode, and always in a match while standing: the weapons bar. */
function ArmsHud() {
  const on = useStore((s) => s.armed && !(inMatch(s) && s.war.out.includes(s.myId)) && !s.phone && !s.editing)
  return on ? <ArmsBar /> : null
}
function Announce() {
  const a = useStore((s) => s.announce)
  // A pod looking for players: Join, while it still has room and you are not already on a pod or in a match
  const open = useStore((s) => {
    if (a?.pod === undefined) return false
    const l = s.war.lobbies[a.pod]
    return !!l?.host && teamOf(s.war, s.myId) < 0 && !seatOf(s.war, s.myId) && l.sides.some((x) => x.length < POD_SIZES[a.pod!])
  })
  const discord = useBiz((s) => s.discord)
  if (!a) return null
  return (
    <p key={a.key} className={`announce tone-${a.kind ?? 'fest'}${a.discord ? ' announce-discord' : ''}`} role="status">
      <Icon n={a.pod !== undefined ? 'rifle' : a.kind === 'music' ? 'music' : a.discord ? 'chat' : 'sky'} />{a.text}
      {open && <button className="btn announce-join" onClick={() => joinFromAfar(a.pod!)}>Join</button>}
      {a.discord && discord && <a className="btn announce-join" href={discord} target="_blank" rel="noopener noreferrer">Join Discord</a>}
    </p>
  )
}
function Splats() {
  const splats = useStore((s) => s.splats)
  return (
    <div className="splats" aria-hidden="true">
      {splats.map((s) => (
        <svg key={s.key} viewBox="0 0 100 100" fill={s.color} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.size, rotate: `${s.key * 67}deg` }}>
          <path d="M50 12c9 0 8 12 17 15s20-6 23 3-11 12-10 21 13 13 8 22-17 0-24 5-6 17-15 16-7-13-15-17-20 4-24-5 10-12 9-21-14-14-9-22 17 0 24-4 7-13 16-13z" /><circle cx="14" cy="22" r="5" /><circle cx="90" cy="90" r="4" /><circle cx="84" cy="12" r="3" />
        </svg>
      ))}
    </div>
  )
}

/**
 * What you can do with the thing in front of you, floating over it in the world (see PromptPin):
 * press E on a keyboard, or tap it.
 */
function PromptTag({ touch }: { touch: boolean }) {
  const prompt = useStore((s) => s.prompt)
  const booth = useStore((s) => s.phone === 'booth')
  // Nothing floats over the photobooth's view
  if (!prompt || booth) return null
  return (
    <button id="prompt3d" key={prompt.key} className="prompt prompt3d docked" onClick={() => prompt.run()}>
      {touch ? <span className="tap" aria-hidden="true"><Icon n="tap" size={18} /></span> : <kbd>E</kbd>}
      <span>{prompt.label}</span>
    </button>
  )
}

const RIDE_NAMES: Record<string, string> = { ferris: 'Ferris wheel', coaster: 'Roller coaster', zip: 'Zip line' }
/** On a ride, an emergency exit at the top of the screen. It asks before it lets you off. */
function RideSeat() {
  const [, tick] = useState(0)
  const on = seat.on && EXIT_RIDES.includes(seat.on.kind) ? seat.on.kind : null
  useEffect(() => {
    // Polled, as seats live outside the store
    const t = setInterval(() => tick((n) => n + 1), 300)
    return () => clearInterval(t)
  }, [])
  if (!on) return null
  const asking = performance.now() - exitAsk.at < EXIT_ASK_MS
  return (
    <div className={`ride-seat${asking ? ' asking' : ''}`} role={asking ? 'alertdialog' : undefined} aria-label={asking ? 'Leave the ride now?' : undefined}>
      {asking ? (
        <>
          <span>Get off the {RIDE_NAMES[on].toLowerCase()} now?</span>
          <button className="btn exit" onClick={emergencyExit}>Yes, get off</button>
          <button className="btn" onClick={() => { exitAsk.at = 0; tick((n) => n + 1) }}>Stay on</button>
        </>
      ) : (
        <>
          <span>{RIDE_NAMES[on]}</span>
          <button className="btn exit" onClick={() => { askExit(); tick((n) => n + 1) }}>Emergency exit</button>
        </>
      )}
    </div>
  )
}

/** Lying in a tent: fall asleep and wake up, and look at the tent from inside or outside. */
function InTent() {
  const fpv = useStore((s) => s.fpv)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 300)
    return () => clearInterval(t)
  }, [])
  if (!inBed()) return null
  const does = (f: () => void) => () => { f(); tick((n) => n + 1) }
  return (
    <div className="ride-seat in-tent">
      <span>{rest.asleep ? 'Sleeping' : `In the ${bedKind()}`}</span>
      <button className="btn primary" onClick={does(() => dozeOff(!rest.asleep))}>{rest.asleep ? 'Wake up' : 'Sleep'}</button>
      {!fpv && <button className="btn" onClick={does(() => lookWithin(!rest.within))}>{rest.within ? 'Look outside' : 'Look inside'}</button>}
    </div>
  )
}

/** While your kite is up: take a picture of yourself with it, let string out or in, or bring it down. */
function KitePill() {
  const up = useStore((s) => s.kite)
  const reel = useStore((s) => s.reel)
  if (!up) return null
  return (
    <div className="ride-seat in-tent kite-bar" role="group" aria-label="Your kite">
      <button className="btn primary" onClick={kiteSelfie}><Icon n="camera" size={18} />Kite selfie</button>
      <button className="btn" disabled={reel === 0} onClick={() => reelKite(-1)}>Reel in</button>
      <button className="btn" disabled={reel === REELS.length - 1} onClick={() => reelKite(1)}>Reel out</button>
      <button className="btn" onClick={stopKite}>Stop</button>
    </div>
  )
}

/** Runs again a few times a second, for what lives outside the store. */
function usePoll<T>(read: () => T) {
  const [v, set] = useState(read)
  useEffect(() => { const t = setInterval(() => set(() => read()), 200); return () => clearInterval(t) }, [])
  return v
}
/** Hand in hand: a kiss, a hug, or a head on their shoulder. */
function CloseBar() {
  const on = usePoll(inKiss)
  const leaning = useStore((s) => s.links.some((l) => l.lean === s.myId))
  if (on) return <button className="status kiss" onClick={endKiss}><Icon n="heart" size={18} />{on === 'hug' ? 'Stop hugging' : 'Stop kissing'}</button>
  return (
    <div className="close-bar" role="group" aria-label="Hand in hand">
      <button className="status kiss" onClick={() => askKiss()}><Icon n="heart" size={18} />Kiss</button>
      <button className="status kiss" onClick={() => askKiss('hug')}>Hug</button>
      <button className="status kiss" aria-pressed={leaning} onClick={() => leanOn(!leaning)}>{leaning ? 'Stop leaning' : 'Lean on'}</button>
    </div>
  )
}
/** Sitting or lying on the ground: whether the body turns with the camera. Lying under the sky also an arm up at a star, or down again. */
function DownBar() {
  const anim = usePoll(() => me.anim)
  const can = usePoll(canTurn)
  const [on, setOn] = useState(turning.on)
  const lying = anim === Anim.lie || anim === Anim.point
  if (!can && !lying) return null
  return (
    <div className="close-bar" role="group" aria-label="On the ground">
      {lying && <button className="status plain" onClick={() => { pointing.on = !pointing.on }}>{anim === Anim.point ? 'Stop pointing' : 'Point at sky'}</button>}
      {can && <button className="status plain" aria-pressed={on} title="Turn your body with the camera" onClick={() => setOn((turning.on = !turning.on))}>{on ? 'Rotate: on' : 'Rotate: off'}</button>}
    </div>
  )
}

function Bottom({ touch }: { touch: boolean }) {
  const items = useCarried()
  // In a match the guns bar takes the bottom of the screen, so the inventory steps aside
  const match = useStore(inMatch)
  const armed = useStore((s) => s.armed)
  const hold = useStore((s) => s.hold)
  const following = useStore((s) => s.following && s.players[s.following]?.name)
  const myId = useStore((s) => s.myId)
  const link = useStore((s) => s.links.find((l) => l.leader === s.myId || l.follower === s.myId))
  const other = useStore((s) => link && s.players[link.leader === myId ? link.follower : link.leader]?.name)
  return (
    <div className="bottom">
      {link?.kind === 'dance' && <DanceMoves />}
      {link?.kind === 'hands' && <CloseBar />}
      <DownBar />
      <InTent />
      <NearBar />
      <KitePill />
      <RiverPill />
      <DivePill />
      <FetchPill />
      <JobPill />
      <WayPill />
      <MovePill touch={touch} />
      {link && link.kind !== 'ride' && <button className="status" onClick={letGo}>{link.kind === 'dance' ? `Dancing with ${other}` : link.kind === 'hands' ? `Holding hands with ${other}` : link.leader === myId ? `Carrying ${other}` : `${other} is carrying you`}<b>{link.kind === 'dance' ? 'Stop' : 'Let go'}</b></button>}
      {following && <button className="status" onClick={() => follow(null)}>Following {following}<b>Stop</b></button>}
      {!touch && !match && !armed && (
        <div className="hotbar">
          {items.slice(0, 9).map((id, i) => (
            <button key={id} aria-pressed={hold === id} title={ITEMS[id].name} aria-label={ITEMS[id].name} onClick={() => equip(id)}><kbd>{i + 1}</kbd><ItemIcon item={id} /></button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Everyone here, richest first, with their coins, like a game's player list. Tab on desktop. */
function Roster() {
  const players = useStore((s) => s.players)
  const rich = useStore((s) => s.rich)
  const myId = useStore((s) => s.myId)
  const online = useStore((s) => s.online)
  const listed = new Set(rich.map(([id]) => id))
  // The richest come from the server; anyone past them is listed by name after
  const rows: [string, number | null][] = [...rich.filter(([id]) => players[id]), ...Object.keys(players).filter((id) => !listed.has(id)).sort((a, b) => players[a].name.localeCompare(players[b].name)).map((id): [string, null] => [id, null])].slice(0, 300) as [string, number | null][]
  return (
    <section className="roster panel" aria-label="Players">
      <header><b>Players</b><small>{online} here</small></header>
      <ol>
        {rows.map(([id, coins], i) => {
          const p = players[id]
          return (
            <li key={id} className={id === myId ? 'me' : undefined}>
              <em>{coins === null ? '' : i + 1}</em>
              <button onClick={() => id !== myId && set({ modal: { k: 'player', id }, roster: false })}><span className="cut">{p.name}</span>{p.hasId && <i className="star"> ★</i>}</button>
              <b>{coins === null ? '–' : <><Icon n="coin" size={14} />{coins.toLocaleString('en-IN')}</>}</b>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** The eye at the top: put the menu away, or see through your avatar's eyes. */
function ViewMenu({ touch }: { touch: boolean }) {
  const fpv = useStore((s) => s.fpv)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('pointerdown', off, true)
    addEventListener('keydown', esc)
    return () => { removeEventListener('pointerdown', off, true); removeEventListener('keydown', esc) }
  }, [open])
  // The keyboard goes back to the game at once
  const pick = (f: () => void) => (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.blur(); setOpen(false); f() }
  return (
    <div className="view-menu" ref={box}>
      <button className="icon-btn" aria-label="View" title="View" aria-haspopup="menu" aria-expanded={open} aria-pressed={fpv} onClick={(e) => { if (e.detail) e.currentTarget.blur(); setOpen(!open) }}><Icon n="eye" /></button>
      {open && (
        <div className="view-drop panel" role="menu">
          <button role="menuitem" className="btn" onClick={pick(() => setBare(true))}><Icon n="eyeOff" size={20} /><span>Hide menu</span>{!touch && <kbd>I</kbd>}</button>
          <button role="menuitem" className="btn" onClick={pick(toggleFpv)}><Icon n="eye" size={20} /><span>{fpv ? 'Turn off FPV mode' : 'Turn on FPV mode'}</span>{!touch && <kbd>`</kbd>}</button>
        </div>
      )}
    </div>
  )
}

/** Top right: your avatar, name and wallet balance. Opens a short menu for the wallet and your things. */
function PlayerMenu({ coins }: { coins: number }) {
  const name = useStore((s) => s.me?.name ?? s.draft.name)
  const look = useStore((s) => s.me?.look ?? s.draft.look)
  const verified = useStore((s) => s.account !== null)
  const wallet = useStore((s) => s.wallet)
  const daily = useStore((s) => s.daily)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', off)
    return () => removeEventListener('pointerdown', off)
  }, [open])
  const go = (v: Partial<ReturnType<typeof get>>) => { setOpen(false); set(v) }
  return (
    <div className="me-menu" data-tour="me" ref={box}>
      <button className="me-pill" aria-expanded={open} aria-label={`${name}, ${coins} coins. Open your menu`} onClick={() => setOpen(!open)}>
        <Face name={name} look={look} size={32} />
        <span><b>{name}{verified && <i className="star" title="Signed in"> ★</i>}</b><small><Icon n="coin" size={14} />{coins.toLocaleString('en-IN')}</small></span>
      </button>
      {open && (
        <div className="me-drop panel" role="menu">
          <p className="me-head"><b>{name}{verified && <i className="star"> ★</i>}</b><small>{verified ? 'Signed in' : 'Guest'}{wallet && ` · Wallet ${wallet}`}</small></p>
          <p className="me-coins"><Icon n="coin" size={22} /><b>{coins.toLocaleString('en-IN')}</b> coins</p>
          <button role="menuitem" className="btn primary" onClick={() => go({ modal: { k: 'coins' } })}>Top up coins</button>
          {daily && <button role="menuitem" className="btn" onClick={() => go({ modal: { k: 'daily' } })}>Claim today's coins</button>}
          <button role="menuitem" className="btn" onClick={() => go({ phone: 'bag', bag: false })}>Inventory</button>
          <button role="menuitem" className="btn" onClick={() => go({ editing: true, phone: null })}>Edit avatar</button>
          <button role="menuitem" className="btn" onClick={() => go({ modal: { k: 'account' } })}>{verified ? 'Your account' : 'Create ID or sign in'}</button>
        </div>
      )}
    </div>
  )
}

/** While dancing with someone: one button per move. Each of you picks your own moves. */
function DanceMoves() {
  const [on, setOn] = useState<number>(Anim.duet)
  return (
    <div className="dance-moves" role="toolbar" aria-label="Dance moves">
      {DANCE_MOVES.map((m) => (
        <button key={m.label} className="btn" aria-pressed={on === m.code} onClick={() => {
          playEmote(m.code, m.ms)
          setOn(m.code)
          // A spin or a dip goes back to swaying once it is done
          if (m.ms) setTimeout(() => setOn((c) => (c === m.code ? Anim.duet : c)), m.ms)
        }}>{m.label}</button>
      ))}
    </div>
  )
}

/** While you put your tent, a chair, a lantern, a bucket or a pot somewhere else: turn it, set it down, or leave it where it was. */
function MovePill({ touch }: { touch: boolean }) {
  const m = useStore((s) => s.moving)
  const sat = usePoll(sitting)
  if (!m) return null
  return (
    <div className="move-pill panel" role="toolbar" aria-label="Move it">
      <p><ItemIcon item={m.kind} size={26} /><span>{sat ? 'Look' : 'Walk'} to where your {m.kind === 'tent' ? 'tent' : m.kind === 'campChair' ? 'chair' : m.kind === 'coffeeTable' ? 'coffee table' : isPot(m.kind) ? 'Zupui' : isBucket(m.kind) ? 'bucket' : m.kind} should go.</span></p>
      <div>
        <button className="btn primary" onClick={placeMove}>Put it here{!touch && <kbd>E</kbd>}</button>
        <button className="btn" onClick={turnMove}>Turn{!touch && <kbd>R</kbd>}</button>
        {m.kind !== 'tent' && <button className="btn" onClick={() => { send({ t: 'gearUp', id: m.id }); set({ moving: null }) }}>Into the bag</button>}
        <button className="btn" onClick={() => set({ moving: null })}>Cancel</button>
      </div>
    </div>
  )
}

export function Asks() {
  const asks = useStore((s) => s.asks)
  const offers = useStore((s) => s.offers)
  const gifts = useStore((s) => s.gifts.length)
  const invites = useStore((s) => s.warInvites.length)
  const players = useStore((s) => s.players)
  useEffect(() => {
    if (!asks.length && !offers.length && !gifts && !invites) return
    const t = setInterval(() => set((s) => ({ asks: s.asks.filter((a) => a.until > Date.now()), offers: s.offers.filter((a) => a.until > Date.now()), gifts: s.gifts.filter((a) => a.until > Date.now()), warInvites: s.warInvites.filter((a) => a.until > Date.now()) })), 1000)
    return () => clearInterval(t)
  }, [asks.length, offers.length, gifts, invites])
  const answer = (from: string, ok: boolean) => {
    const { kind, pot } = get().asks.find((a) => a.from === from) ?? {}
    if (kind === 'booth') { if (ok) send({ t: 'podJoin', from }) }
    else if (kind === 'tent') send({ t: 'tentLet', from, ok })
    else if (kind === 'pot') { if (pot !== undefined) send({ t: 'potLet', id: pot, from, ok }) }
    else send(kind === 'kiss' || kind === 'hug' ? { t: 'kissAnswer', from, ok } : { t: 'answer', from, ok })
    set({ asks: get().asks.filter((a) => a.from !== from) })
  }
  const take = ({ from, item }: (typeof offers)[number], ok: boolean) => {
    send({ t: 'take', from, ok })
    set({ offers: get().offers.filter((a) => a.from !== from) })
    if (!ok) return
    collect(item)
    if (get().hold !== item) equip(item)
    blip('good')
  }
  return (
    <div className="asks">
      <JobCards />
      <GiftAsks />
      <WarInvites />
      <InvAsks />
      <SpeakerAsks />
      {offers.map((a) => (
        <div key={`o${a.from}`} className="panel" role="alertdialog" aria-label="Gift">
          <p className="offer"><ItemIcon item={a.item} size={44} /><span><b>{players[a.from]?.name}</b> wants to give you a {ITEMS[a.item].name.toLowerCase()}.</span></p>
          <div><button className="btn" onClick={() => take(a, false)}>No thanks</button><button className="btn primary" onClick={() => take(a, true)}>Take it</button></div>
        </div>
      ))}
      {asks.map((a) => (
        <div key={a.from} className="panel" role="alertdialog" aria-label="Request">
          <p><b>{players[a.from]?.name}</b> wants to {a.kind === 'tent' ? 'come into your tent' : a.kind === 'pot' ? 'drink from your Zupui' : a.kind === 'booth' ? 'take a photobooth photo with you' : a.kind === 'kiss' ? 'kiss you' : a.kind === 'hug' ? 'hug you' : a.kind === 'carry' ? 'carry you' : a.kind === 'dance' ? 'dance with you' : 'hold your hand'}.</p>
          <div><button className="btn" onClick={() => answer(a.from, false)}>No thanks</button><button className="btn primary" onClick={() => answer(a.from, true)}>Accept</button></div>
        </div>
      ))}
    </div>
  )
}

export function Connection() {
  const conn = useStore((s) => s.conn)
  if (conn === 'online') return null
  if (conn === 'away')
    return <div className="scrim"><section className="sheet panel" role="alertdialog" aria-label="You were away"><h2>You were away for a while</h2><p>Nobody moved or tapped anything here for {AFK_MS / 60_000} minutes, so you were sent out to make room. Your coins and things are safe.</p><button className="btn primary" onClick={() => location.reload()}>Come back in</button></section></div>
  if (conn === 'removed' || conn === 'banned')
    return <div className="scrim"><section className="sheet panel" role="alertdialog" aria-label="You were removed"><h2>{conn === 'banned' ? 'You cannot come in' : 'You were sent out'}</h2><p>{conn === 'banned' ? 'A moderator has banned this browser from the fest.' : 'A moderator removed you. Please keep it friendly if you come back.'} If you think this is a mistake, <a href="/contact">write to us</a>.</p>{conn === 'removed' && <button className="btn primary" onClick={() => location.reload()}>Come back in</button>}</section></div>
  if (conn === 'newer')
    return <div className="scrim"><section className="sheet panel" role="status"><h2>A new version is out</h2><p>It loads by itself in a moment, and you come back right where you are now.</p><button className="btn primary" onClick={() => location.reload()}>Reload now</button></section></div>
  if (conn === 'older')
    return <div className="scrim"><section className="sheet panel" role="status"><h2>The fest is updating</h2><p>We are putting up something new. Stay here and you will come in by yourself as soon as it is ready, usually within a few minutes.</p><button className="btn primary" onClick={() => location.reload()}>Try again now</button></section></div>
  if (conn === 'full')
    return <div className="scrim"><section className="sheet panel"><h2>The ground is full</h2><p>Every spot is taken right now. Try again in a minute.</p><button className="btn primary" onClick={() => location.reload()}>Try again</button></section></div>
  return <p className="conn" role="status">{conn === 'connecting' ? 'Joining the fest…' : 'Connection lost. Reconnecting…'}</p>
}

/** Frames per second, counted over half a second and written straight into the text, so it costs no re-render. */
function Fps() {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frames = 0
    let from = performance.now()
    let raf = 0
    const tick = (now: number) => {
      frames++
      if (now - from >= 500) {
        if (el.current) el.current.textContent = `${Math.round((frames * 1000) / (now - from))} fps`
        frames = 0
        from = now
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <span className="fps" ref={el} aria-hidden="true">-- fps</span>
}
