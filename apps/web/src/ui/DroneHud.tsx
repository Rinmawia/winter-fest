import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DRONE_MS, DRONE_STILL_MS, type DroneAt } from '@winter-fest/shared'
import { DRONE, type TrackMode, followMe, minimizeDrone, openDrone, setHd, setRealistic, recordMax, stopRecording, dollyZoom, drone, droneSnapshot, levelDrone, recordingSince, setTrackMode, stopDrone, toggleRecording, track, untrack, zoomDrone } from '../lib/drone.ts'
import { saveLocal } from '../lib/cookies.ts'
import { inMatch, myEmotes, playEmote } from '../lib/actions.ts'
import { CATS } from '../lib/cats.ts'
import { ents, input, me } from '../lib/runtime.ts'
import { get, set, useStore } from '../lib/store.ts'
import { LANDMARKS, type Target, bulldog, cat, landmark, player } from '../lib/track.ts'
import { Chat, TouchChat } from './Chat.tsx'
import { Asks, Connection } from './Hud.tsx'
import { send } from '../lib/net.ts'
import { rectOf } from '../lib/rect.ts'
import { Icon } from './Icon.tsx'
import { MoveStick } from './Joysticks.tsx'

/** A button that flies up or down while it is held. */
function Hold({ dir, label, small }: { dir: 1 | -1; label: string; small?: boolean }) {
  const stop = () => { if (input.droneY === dir) input.droneY = 0 }
  useEffect(() => stop, [])
  return <button className={small ? 'btn' : 'round small'} aria-label={`${label}, hold`} onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.droneY = dir }} onPointerUp={stop} onPointerCancel={stop}><span aria-hidden="true">{dir > 0 ? '▲' : '▼'}</span></button>
}

/** A button that turns the drone while it is held: -1 is to the left. Round on touch screens. */
function TurnHold({ dir, round }: { dir: 1 | -1; round?: boolean }) {
  const stop = () => { if (input.droneTurn === dir) input.droneTurn = 0 }
  useEffect(() => stop, [])
  const label = dir > 0 ? 'Turn right' : 'Turn left'
  return <button className={`${round ? 'round small' : 'btn'} drone-turn${dir > 0 ? ' right' : ''}`} title={round ? undefined : `${label}, hold`} aria-label={`${label}, hold`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.droneTurn = dir }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}><Icon n="turn" size={round ? 26 : 18} /></button>
}

/** A button that flies the drone itself closer (1) or farther away (-1) while it is held. */
function NearHold({ dir, round }: { dir: 1 | -1; round?: boolean }) {
  const stop = () => { if (input.droneNear === dir) input.droneNear = 0 }
  useEffect(() => stop, [])
  const label = dir > 0 ? 'Closer' : 'Farther'
  return <button className={`${round ? 'round small' : 'btn'} drone-near`} title={round ? undefined : `Flies the drone ${dir > 0 ? 'closer' : 'farther away'}. The lens stays as it is`} aria-label={`Fly ${label.toLowerCase()}, hold`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.droneNear = dir }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}>{label}</button>
}

/** Full HD, or 720p for a lighter video. It stays as it is while filming. */
function HdSwitch({ keys, short }: { keys?: boolean; /** A plain button that lights up, where there is little room. */ short?: boolean }) {
  const hd = useStore((s) => s.droneHd)
  const recording = useStore((s) => s.droneRec)
  return <button className={short ? 'btn drone-hd' : 'btn drone-real'} role="switch" aria-checked={hd} aria-label="HD" aria-disabled={recording} title={hd ? 'Full HD: 1920x1080, or 1080x1920 upright' : '720p, for slower devices and smaller files'} onClick={() => setHd(!hd)}>HD{!short && <i aria-hidden="true" />}{keys && <kbd>N</kbd>}</button>
}

/** How long the video is so far. */
function Clock() {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
  const gone = Date.now() - recordingSince()
  const most = recordMax()
  const time = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
  return <b className="drone-rec">● {time(Math.min(gone, most))}{Number.isFinite(most) && <small> / {time(most)}</small>}</b>
}

const MODES: [TrackMode, string, string][] = [['aim', 'Aim', 'Keep it in the picture while you fly'], ['follow', 'Follow', 'Fly along with it'], ['orbit', 'Orbit', 'Circle round it. Choose again to turn the other way']]

/** Corners round what is tracked. Drawn over the page, so it is never in a snapshot or video. */
function Marker({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const el = ref.current
      if (!el) return
      const { x, y, on } = drone.mark
      const box = el.parentElement!
      el.style.opacity = on ? '1' : '0'
      if (on) el.style.transform = `translate(${x * box.clientWidth}px, ${y * box.clientHeight}px)`
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div ref={ref} className="drone-mark" aria-hidden="true"><i /><span>{name}</span></div>
}

/** The lens: closer, further, and the number between them goes back to normal. */
function Zoom() {
  const [z, setZ] = useState(drone.zoom)
  useEffect(() => { const t = setInterval(() => setZ(drone.zoom), 150); return () => clearInterval(t) }, [])
  const by = (f: number) => { zoomDrone(f); setZ(drone.zoom) }
  return (
    <span className="drone-zoom" role="group" aria-label="Zoom">
      <button className="btn" aria-label="Zoom out" onClick={() => by(1.35)}>−</button>
      <button className="btn" aria-label={`Zoom ${z.toFixed(1)} times. Back to normal`} title="Back to normal" onClick={() => by(drone.zoom)}>{z.toFixed(1)}×</button>
      <button className="btn" aria-label="Zoom in" onClick={() => by(1 / 1.35)}>+</button>
    </span>
  )
}

/** Rolls the camera over while it is held. */
function RollHold({ dir }: { dir: 1 | -1 }) {
  const stop = () => { if (input.droneRoll === dir) input.droneRoll = 0 }
  useEffect(() => stop, [])
  return <button className="btn" title="Hold to roll" aria-label={dir > 0 ? 'Roll right, hold' : 'Roll left, hold'} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.droneRoll = dir }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}>{dir > 0 ? '↻' : '↺'}</button>
}

/** What the film camera can do: a soft background, rolling over, and the dolly zoom. */
function Lens({ touch }: { touch: boolean }) {
  const [, tick] = useState(0)
  const again = () => tick((n) => n + 1)
  useEffect(() => { const t = setInterval(again, 150); return () => clearInterval(t) }, [])
  // Within half a turn either way
  const turned = Math.round((Math.atan2(Math.sin(drone.bank), Math.cos(drone.bank)) * 180) / Math.PI)
  const dolly = (dir: 1 | -1, label: string, title: string) => <button className="btn" title={title} aria-label={`Dolly zoom ${label.toLowerCase()}`} aria-pressed={drone.dolly === dir} onClick={() => { dollyZoom(dir); again() }}>{drone.dolly === dir ? 'Stop' : label}{!touch && <kbd>{dir > 0 ? 'I' : 'O'}</kbd>}</button>
  return (
    <div className="drone-bar drone-lens panel" role="toolbar" aria-label="Camera effects" onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
      <span role="group" aria-label="Depth of field">
        <button className="btn" title="Depth of field: only what you track, or what is in the middle, stays sharp" aria-pressed={drone.soft} onClick={() => { drone.soft = !drone.soft; again() }}>Blur{!touch && <kbd>B</kbd>}</button>
        {drone.soft && <input type="range" min={0} max={100} value={drone.depth} aria-label="How much blur" onChange={(e) => { drone.depth = Number(e.target.value); saveLocal('droneDepth', drone.depth); again() }} onPointerUp={(e) => e.currentTarget.blur()} />}
      </span>
      <span role="group" aria-label="Roll">
        <i>Roll</i>
        <RollHold dir={-1} />
        <button className="btn" title="Level again" aria-label={`Rolled ${turned} degrees. Level again`} onClick={levelDrone}>{turned}°</button>
        <RollHold dir={1} />
      </span>
      <span role="group" aria-label="Dolly zoom">
        <i>Dolly zoom</i>
        {dolly(1, 'In', 'Flies in while the lens widens, so the background moves away')}
        {dolly(-1, 'Out', 'Flies out while the lens zooms in, so the background comes closer')}
      </span>
    </div>
  )
}

/** Everyone and everything there is to track, by name. */
function TrackList() {
  const players = useStore((s) => s.players)
  const myId = useStore((s) => s.myId)
  const [find, setFind] = useState('')
  const q = find.trim().toLowerCase()
  const blocked = useStore((s) => s.blocked)
  const people = Object.keys(players).filter((id) => id === myId || (ents.has(id) && !blocked.includes(id))).map(player).sort((a, b) => a.name.localeCompare(b.name))
  const groups: [string, Target[]][] = [['Players', people], ['Places', LANDMARKS.map(landmark)], ['Cats and dogs', [...CATS.map((_, i) => cat(i)), bulldog]]]
  const shown = groups.map(([title, all]) => [title, all.filter((t) => t.name.toLowerCase().includes(q))] as const).filter(([, all]) => all.length)
  return (
    <section className="drone-list panel" aria-label="Track">
      <input type="search" value={find} placeholder="Find a player or place" aria-label="Find a player or place" autoComplete="off" onChange={(e) => setFind(e.target.value)} />
      <div>
        {shown.map(([title, all]) => (
          <div key={title}>
            <h3>{title}</h3>
            {all.slice(0, 200).map((t) => <button key={t.kind === 'player' ? t.id : t.name} className="btn" onClick={() => track(t)}><span className="cut">{t.name}</span></button>)}
          </div>
        ))}
        {!shown.length && <p>Nobody and nothing by that name.</p>}
      </div>
    </section>
  )
}

/** Runs as long as the drone is in the air, on the whole screen or minimized: tells the others where it is, and ends videos and flights that have to end. */
export function DroneLink() {
  const war = useStore(inMatch)
  // Called into a match: down it comes
  useEffect(() => { if (war) stopDrone() }, [war])
  // The avatar stands still all this time, so the server is told that somebody is here
  useEffect(() => {
    let last = Date.now()
    const here = () => { last = Date.now() }
    const kinds = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const
    for (const k of kinds) addEventListener(k, here, { passive: true })
    const t = setInterval(() => { if (Date.now() - last < 60_000) send({ t: 'here' }) }, 60_000)
    return () => { clearInterval(t); for (const k of kinds) removeEventListener(k, here) }
  }, [])
  // Where it flies, for everybody near it
  useEffect(() => {
    let sent = ''
    let at = 0
    const t = setInterval(() => {
      const r = (n: number) => Math.round(n * 100) / 100
      const { eye, yaw, pitch } = drone
      const p: DroneAt = [r(eye.x), r(eye.y), r(eye.z), r(yaw), r(pitch), get().droneRec ? 1 : 0]
      if (String(p) === sent && Date.now() - at < DRONE_STILL_MS) return
      sent = String(p)
      at = Date.now()
      send({ t: 'drone', p })
    }, DRONE_MS)
    return () => {
      clearInterval(t)
      send({ t: 'drone', p: null })
      // Out of the fest with the drone still up
      if (get().phase !== 'play') stopDrone()
    }
  }, [])
  useEffect(() => {
    const t = setInterval(() => { if (get().droneRec && Date.now() - recordingSince() >= recordMax()) stopRecording() }, 250)
    return () => clearInterval(t)
  }, [])
  return null
}

/** The minimized drone, over your own view: a small bar with the few buttons it needs, and the rest under More. Drag it anywhere by its left end. */
export function DroneMini() {
  const recording = useStore((s) => s.droneRec)
  const on = useStore((s) => s.droneTrack)
  const real = useStore((s) => s.quality === 'ultra')
  const [more, setMore] = useState(false)
  const [fast, setFast] = useState(drone.fast)
  const box = useRef<HTMLElement>(null)
  const at = useRef({ x: 0, y: 0, from: null as { x: number; y: number } | null })
  /** Moves it by this much, but never off the screen. */
  const move = (x: number, y: number) => {
    const el = box.current
    if (!el) return
    const p = at.current
    const r = rectOf(el)
    p.x += Math.max(6 - r.left, Math.min(innerWidth - 6 - r.right, x))
    p.y += Math.max(6 - r.top, Math.min(innerHeight - 6 - r.bottom, y))
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1
    el.style.translate = `${p.x / ui}px ${p.y / ui}px`
  }
  // Opening it, or turning the phone, may take it past an edge
  useLayoutEffect(() => { move(0, 0) }, [more])
  useEffect(() => {
    const fit = () => {
      Object.assign(at.current, { x: 0, y: 0 })
      if (box.current) box.current.style.translate = ''
      move(0, 0)
    }
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  const drag = (e: React.PointerEvent) => {
    const { from } = at.current
    if (!from) return
    move(e.clientX - from.x, e.clientY - from.y)
    at.current.from = { x: e.clientX, y: e.clientY }
  }
  const drop = () => { at.current.from = null }
  const self = drone.target?.kind === 'player' && drone.target.id === me.id
  return (
    <section ref={box} className="drone-mini panel" aria-label="Drone" onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
      <div className="drone-mini-main">
        <div className="drone-mini-grip" title="Drag to move" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at.current.from = { x: e.clientX, y: e.clientY } }} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>{recording ? <Clock /> : <Icon n="drone" size={22} />}</div>
        <button className={recording ? 'icon-btn rec on' : 'icon-btn rec'} aria-label={recording ? 'Stop recording' : 'Record video'} title={recording ? 'Stop recording' : 'Record video'} aria-pressed={recording} onClick={toggleRecording}><i aria-hidden="true" /></button>
        <button className="icon-btn" aria-label="Snapshot" title="Snapshot" onClick={() => void droneSnapshot()}><Icon n="camera" size={18} /></button>
        <button className="icon-btn" aria-label="Fly it again" title="Fly it again (0)" onClick={openDrone}><Icon n="expand" size={18} /></button>
        <button className="icon-btn" aria-label="Land the drone" title="Land the drone" onClick={stopDrone}><Icon n="close" size={18} /></button>
        <button className="icon-btn drone-mini-more" aria-label={more ? 'Fewer controls' : 'More controls'} title={more ? 'Fewer controls' : 'More controls'} aria-expanded={more} onClick={() => setMore(!more)}><Icon n="chevron" size={18} /></button>
      </div>
      {more && (
        <div className="drone-mini-all">
          {!self && <p><span className="cut">Filming {on?.name}</span><button className="btn" onClick={followMe}>Film me</button></p>}
          <div className="seg" role="group" aria-label="How it films">{MODES.map(([m, label, title]) => <button key={m} title={m === 'aim' ? 'Stay in one place and turn to it' : title} aria-pressed={on?.mode === m} onClick={() => setTrackMode(m)}>{m === 'aim' ? 'Stay' : label}{m === 'orbit' && on?.mode === m && (on.dir > 0 ? ' ↺' : ' ↻')}</button>)}</div>
          <p><i>Turn</i><TurnHold dir={-1} /><TurnHold dir={1} /><i>Height</i><Hold dir={1} label="Fly up" small /><Hold dir={-1} label="Fly down" small /></p>
          <p><i>Drone</i><NearHold dir={1} /><NearHold dir={-1} /></p>
          <p><i>Lens</i><Zoom /><button className="btn" aria-label={`Speed: ${fast ? 'fast' : 'slow'}`} aria-pressed={fast} onClick={() => { drone.fast = !drone.fast; setFast(drone.fast) }}>{fast ? 'Fast' : 'Slow'}</button></p>
          <Lens touch />
          <HdSwitch />
          <button className="btn drone-real" role="switch" aria-checked={real} onClick={() => setRealistic(!real)}>Realistic<i aria-hidden="true" /></button>
        </div>
      )}
    </section>
  )
}

/**
 * What you see while flying the drone: a slim bar, the fest chat with its box, and, on touch
 * screens, a stick and up and down buttons. None of it is in the snapshots and videos.
 */
export function DroneHud() {
  const touch = useStore((s) => s.touch)
  const recording = useStore((s) => s.droneRec)
  const chat = useStore((s) => s.chatOverlay)
  const typing = useStore((s) => s.typing)
  const on = useStore((s) => s.droneTrack)
  const list = useStore((s) => s.droneList)
  const owned = useStore((s) => s.owned)
  const legend = useStore((s) => s.me?.look.legend)
  const [moves, setMoves] = useState(false)
  const [lens, setLens] = useState(false)
  const self = !!on && drone.target?.kind === 'player' && drone.target.id === me.id
  const real = useStore((s) => s.quality === 'ultra')
  const [fast, setFast] = useState(drone.fast)
  const speed = () => { drone.fast = !drone.fast; setFast(drone.fast) }
  return (
    <div className="drone-hud">
      {on && <Marker name={on.name} />}
      {/* What is outside this is not in the video */}
      {recording && <div className="drone-frame" aria-hidden="true" />}
      <div className="drone-top">
      <div className="drone-bar panel" role="toolbar" aria-label="Drone" onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
        {recording ? <Clock /> : <b>Drone</b>}
        <button className="btn" aria-label="Snapshot" onClick={() => void droneSnapshot()}><Icon n="camera" size={18} /><span className="word">Snapshot</span>{!touch && <kbd>F</kbd>}</button>
        <button aria-label={recording ? 'Stop recording' : 'Record video'} className={recording ? 'btn danger' : 'btn'} aria-pressed={recording} onClick={toggleRecording}>{recording ? 'Stop' : 'Record'}{!touch && <kbd>R</kbd>}</button>
        <HdSwitch keys={!touch} short={touch} />
        <button className="btn" title={`${fast ? DRONE.fast : DRONE.slow} m/s`} aria-label={`Speed: ${fast ? 'fast' : 'slow'}`} aria-pressed={fast} onClick={speed}>{fast ? 'Fast' : 'Slow'}</button>
        <Zoom />
        {!touch && <span className="drone-zoom" role="group" aria-label="Turn the drone"><kbd>J</kbd><TurnHold dir={-1} /><TurnHold dir={1} /><kbd>K</kbd></span>}
        {!touch && <span className="drone-zoom" role="group" aria-label="Move the drone"><kbd>Y</kbd><NearHold dir={1} /><NearHold dir={-1} /><kbd>H</kbd></span>}
        <button className="btn" aria-expanded={list} onClick={() => set({ droneList: !list })}><Icon n="target" size={18} />Track{!touch && <kbd>G</kbd>}</button>
        <button className="btn" title="Blur, roll and dolly zoom" aria-pressed={lens} aria-expanded={lens} onClick={() => setLens(!lens)}><Icon n="portrait" size={18} />Effects</button>
        <button className="btn drone-real" role="switch" aria-checked={real} title="Shadows, light rays and film colors for this flight" onClick={() => setRealistic(!real)}>Realistic<i aria-hidden="true" />{!touch && <kbd>P</kbd>}</button>
        <button className="btn" aria-label="Chat" aria-pressed={chat} onClick={() => set({ chatOverlay: !chat, typing: false })}><Icon n="chat" size={18} /><span className="word">{chat ? 'Hide chat' : 'Chat'}</span></button>
        <button className="btn" title="Play on while the drone films you" aria-label="Minimize" onClick={minimizeDrone}><Icon n="shrink" size={18} /><span className="word">Minimize</span>{!touch && <kbd>M</kbd>}</button>
        <button className="btn primary" onClick={stopDrone}><Icon n="close" size={18} />Land{!touch && <kbd>Esc</kbd>}</button>
      </div>
      {lens && <Lens touch={touch} />}
      {on && (
        <div className="drone-bar drone-tracking panel" role="toolbar" aria-label={`Tracking ${on.name}`} onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
          <b className="cut">{on.name}</b>
          <div className="seg">{MODES.map(([m, label, title], i) => <button key={m} title={title} aria-pressed={on.mode === m} onClick={() => setTrackMode(m)}>{label}{m === 'orbit' && on.mode === m && (on.dir > 0 ? ' ↺' : ' ↻')}{!touch && <kbd>{i + 1}</kbd>}</button>)}</div>
          {self && <button className="btn" aria-label="Emotes" aria-expanded={moves} onClick={() => setMoves(!moves)}><Icon n="smile" size={18} /><span className="word">Emotes</span></button>}
          <button className="btn" aria-label="Stop tracking" onClick={untrack}>Stop<span className="word"> tracking</span>{!touch && <kbd>X</kbd>}</button>
        </div>
      )}
      {self && moves && !list && <div className={touch ? 'drone-moves panel touch' : 'drone-moves panel'}>{myEmotes(owned, legend).map(({ label, code, ms }) => <button key={label} className="btn" onClick={(e) => { playEmote(code, ms); if (e.detail) e.currentTarget.blur() }}>{label}</button>)}</div>}
      {list && <TrackList />}
      </div>
      {chat && !(touch && typing) && <div className={touch ? 'drone-chat touch' : 'drone-chat'}><Chat open /></div>}
      {!touch && <p className="drone-help">{!on ? 'WASD to fly · mouse to look · Space or E up · Q or C down · Shift for speed · click anything to track it · scroll to zoom · Enter to chat' : on.mode === 'aim' ? 'WASD to fly · Space or E up · Q or C down · drag to frame it · scroll to zoom · Enter to chat' : `W and S closer or further · A and D ${on.mode === 'orbit' ? 'change direction' : 'go round'} · Space or E up · Q or C down · drag to go round · scroll to zoom`}</p>}
      {touch && (
        <>
          {!typing && <MoveStick />}
          {!typing && <div className="drone-updown"><TurnHold dir={-1} round /><TurnHold dir={1} round /><NearHold dir={1} round /><NearHold dir={-1} round /><Hold dir={1} label="Fly up" /><Hold dir={-1} label="Fly down" /><button className="round small" aria-label="Chat" onClick={() => set({ typing: true })}><Icon n="chat" size={22} /></button></div>}
          <TouchChat />
        </>
      )}
      <Asks />
      <Connection />
    </div>
  )
}
