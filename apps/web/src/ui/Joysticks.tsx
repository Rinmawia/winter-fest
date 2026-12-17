import { useEffect, useRef, useState } from 'react'
import { aiming, toggleScope, useHeld } from '../lib/actions.ts'
import { turn } from '../lib/input.ts'
import { input } from '../lib/runtime.ts'
import { get, set, useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'

const R = 46
function MoveStick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const id = useRef<number | null>(null)
  const out = input.stick
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return
    const r = e.currentTarget.getBoundingClientRect()
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.37)
    let y = (e.clientY - r.top - r.height / 2) / (r.width * 0.37)
    const d = Math.hypot(x, y)
    if (d > 1) { x /= d; y /= d }
    out.x = x
    out.y = y
    setKnob({ x, y })
  }
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current) return
    id.current = null
    out.x = out.y = 0
    setKnob({ x: 0, y: 0 })
  }
  // Opening the phone can take the stick away mid-push
  useEffect(() => () => { out.x = out.y = 0 }, [out])
  return (
    <div className="stick" role="application" aria-label="Move"
      onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <i style={{ transform: `translate(${knob.x * R}px, ${knob.y * R}px)` }} />
    </div>
  )
}

/** One use per press. With the blaster it is a trigger: hold to keep firing, and drag on it to aim. */
function UseButton() {
  const hold = useStore((s) => s.hold)
  const last = useRef<{ x: number; y: number } | null>(null)
  const stop = () => {
    last.current = null
    input.fire = false
  }
  useEffect(() => stop, [])
  if (!hold) return null
  return (
    <button className="round" aria-label="Use item" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!aiming()) return useHeld()
        e.currentTarget.setPointerCapture(e.pointerId)
        last.current = { x: e.clientX, y: e.clientY }
        input.fire = true
      }}
      onPointerMove={(e) => {
        if (!last.current) return
        turn((e.clientX - last.current.x) * 0.005, (e.clientY - last.current.y) * 0.004)
        last.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onClick={(e) => e.detail === 0 && useHeld()}><ItemIcon item={hold} size={32} /></button>
  )
}

/** Swaps the blaster between over the shoulder and through the scope. */
export function ScopeButton() {
  const on = useStore(aiming)
  const scope = useStore((s) => s.scope)
  const touch = useStore((s) => s.touch)
  return on ? <button className="round" aria-label="Scope" title="Scope (Z or right click)" aria-pressed={scope} onClick={toggleScope}><Icon n="scope" size={28} />{!touch && <kbd>Z</kbd>}</button> : null
}

/** Bottom right on every screen. */
export function PhoneButton() {
  const phone = useStore((s) => s.phone)
  const unread = useStore((s) => s.unreadDm + s.snaps.filter((x) => !x.mine && !s.seenSnaps.includes(x.id)).length)
  return <button className="round" aria-label="Phone" title="Phone (P)" aria-pressed={phone !== null} onClick={() => set({ phone: get().phone ? null : 'home', bag: false })}><Icon n="phone" size={26} />{unread > 0 && !phone && <em>{unread}</em>}</button>
}

export function TouchControls() {
  const phone = useStore((s) => s.phone)
  if (phone === 'edit') return null
  return (
    <>
      <MoveStick />
      {phone !== 'camera' && (
        <div className="touch-buttons">
          {!phone && <ScopeButton />}
          {!phone && <UseButton />}
          <PhoneButton />
          <button className="round big" aria-label="Jump" onPointerDown={() => { input.jump = true }}><Icon n="jump" size={32} /></button>
        </div>
      )}
    </>
  )
}
