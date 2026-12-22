import { useEffect, useState } from 'react'
import { DRONE, drone, droneSnapshot, recordingSince, stopDrone, toggleRecording } from '../lib/drone.ts'
import { input } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { Chat, TouchChat } from './Chat.tsx'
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
  const s = Math.floor((Date.now() - recordingSince()) / 1000)
  return <b className="drone-rec">● {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</b>
}

/**
 * What the admin sees while flying the drone: a slim bar, the fest chat with its box, and, on touch
 * screens, a stick and up and down buttons. None of it is in the snapshots and videos.
 */
export function DroneHud() {
  const touch = useStore((s) => s.touch)
  const recording = useStore((s) => s.droneRec)
  const chat = useStore((s) => s.chatOverlay)
  const typing = useStore((s) => s.typing)
  const [fast, setFast] = useState(drone.fast)
  const speed = () => { drone.fast = !drone.fast; setFast(drone.fast) }
  return (
    <div className="drone-hud">
      <div className="drone-bar panel" role="toolbar" aria-label="Drone" onClick={(e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }}>
        <b>Drone</b>
        {recording && <Clock />}
        <button className="btn" onClick={() => void droneSnapshot()}><Icon n="camera" size={18} />Snapshot{!touch && <kbd>F</kbd>}</button>
        <button className={recording ? 'btn danger' : 'btn'} aria-pressed={recording} onClick={toggleRecording}>{recording ? 'Stop recording' : 'Record video'}{!touch && <kbd>R</kbd>}</button>
        <button className="btn" aria-pressed={fast} onClick={speed}>{fast ? `Fast, ${DRONE.fast} m/s` : `Slow, ${DRONE.slow} m/s`}</button>
        <button className="btn" aria-pressed={chat} onClick={() => set({ chatOverlay: !chat, typing: false })}><Icon n="chat" size={18} />{chat ? 'Hide chat' : 'Show chat'}</button>
        <button className="btn primary" onClick={stopDrone}><Icon n="close" size={18} />Land{!touch && <kbd>Esc</kbd>}</button>
      </div>
      {chat && !(touch && typing) && <div className={touch ? 'drone-chat touch' : 'drone-chat'}><Chat open /></div>}
      {!touch && <p className="drone-help">WASD to fly · mouse to look · Space or E up · Q or C down · hold Shift for speed · Enter to chat</p>}
      {touch && (
        <>
          {!typing && <MoveStick />}
          {!typing && <div className="drone-updown"><Hold dir={1} label="Fly up" /><Hold dir={-1} label="Fly down" /><button className="round small" aria-label="Chat" onClick={() => set({ typing: true })}><Icon n="chat" size={22} /></button></div>}
          <TouchChat />
        </>
      )}
    </div>
  )
}
