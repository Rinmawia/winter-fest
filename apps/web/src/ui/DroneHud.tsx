import { useEffect, useRef, useState } from 'react'
import { DRONE, type TrackMode, recordMax, stopRecording, drone, droneSnapshot, recordingSince, setTrackMode, stopDrone, toggleRecording, track, untrack, zoomDrone } from '../lib/drone.ts'
import { inMatch, myEmotes, playEmote } from '../lib/actions.ts'
import { CATS } from '../lib/cats.ts'
import { ents, input, me } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { LANDMARKS, type Target, cat, landmark, player } from '../lib/track.ts'
import { Chat, TouchChat } from './Chat.tsx'
import { Asks, Connection } from './Hud.tsx'
import { send } from '../lib/net.ts'
import { Icon } from './Icon.tsx'
import { MoveStick } from './Joysticks.tsx'

/** A button that flies up or down while it is held. */
function Hold({ dir, label }: { dir: 1 | -1; label: string }) {
  const stop = () => { if (input.droneY === dir) input.droneY = 0 }
  useEffect(() => stop, [])
  return <button className="round small" aria-label={label} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.droneY = dir }} onPointerUp={stop} onPointerCancel={stop}><span aria-hidden="true">{dir > 0 ? '▲' : '▼'}</span></button>
}

function Clock() {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
  const gone = Date.now() - recordingSince()
  const most = recordMax()
  const full = gone >= most
  useEffect(() => { if (full) stopRecording() }, [full])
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

/** Everyone and everything there is to track, by name. */
function TrackList() {
  const players = useStore((s) => s.players)
  const myId = useStore((s) => s.myId)
  const [find, setFind] = useState('')
  const q = find.trim().toLowerCase()
  const blocked = useStore((s) => s.blocked)
  const people = Object.keys(players).filter((id) => id === myId || (ents.has(id) && !blocked.includes(id))).map(player).sort((a, b) => a.name.localeCompare(b.name))
  const groups: [string, Target[]][] = [['Players', people], ['Places', LANDMARKS.map(landmark)], ['Cats', CATS.map((_, i) => cat(i))]]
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
  const war = useStore(inMatch)
  const owned = useStore((s) => s.owned)
  const legend = useStore((s) => s.me?.look.legend)
  const [moves, setMoves] = useState(false)
  const self = !!on && drone.target?.kind === 'player' && drone.target.id === me.id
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
  const [fast, setFast] = useState(drone.fast)
  const speed = () => { drone.fast = !drone.fast; setFast(drone.fast) }
  return (
    <div className="drone-hud">
      {on && <Marker name={on.name} />}
      <div className="drone-top">
      <div className="drone-bar panel" role="toolbar" aria-label="Drone" onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
        {recording ? <Clock /> : <b>Drone</b>}
        <button className="btn" aria-label="Snapshot" onClick={() => void droneSnapshot()}><Icon n="camera" size={18} /><span className="word">Snapshot</span>{!touch && <kbd>F</kbd>}</button>
        <button aria-label={recording ? 'Stop recording' : 'Record video'} className={recording ? 'btn danger' : 'btn'} aria-pressed={recording} onClick={toggleRecording}>{recording ? 'Stop' : 'Record'}{!touch && <kbd>R</kbd>}</button>
        <button className="btn" title={`${fast ? DRONE.fast : DRONE.slow} m/s`} aria-label={`Speed: ${fast ? 'fast' : 'slow'}`} aria-pressed={fast} onClick={speed}>{fast ? 'Fast' : 'Slow'}</button>
        <Zoom />
        <button className="btn" aria-expanded={list} onClick={() => set({ droneList: !list })}><Icon n="target" size={18} />Track{!touch && <kbd>G</kbd>}</button>
        <button className="btn" aria-label="Chat" aria-pressed={chat} onClick={() => set({ chatOverlay: !chat, typing: false })}><Icon n="chat" size={18} /><span className="word">{chat ? 'Hide chat' : 'Chat'}</span></button>
        <button className="btn primary" onClick={stopDrone}><Icon n="close" size={18} />Land{!touch && <kbd>Esc</kbd>}</button>
      </div>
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
          {!typing && <div className="drone-updown"><Hold dir={1} label="Fly up" /><Hold dir={-1} label="Fly down" /><button className="round small" aria-label="Chat" onClick={() => set({ typing: true })}><Icon n="chat" size={22} /></button></div>}
          <TouchChat />
        </>
      )}
      <Asks />
      <Connection />
    </div>
  )
}
