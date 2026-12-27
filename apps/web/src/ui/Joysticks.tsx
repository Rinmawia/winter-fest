import { useEffect, useRef, useState } from 'react'
import { aiming, gunNow, inMatch, toggleScope, useHeld } from '../lib/actions.ts'
import { turn } from '../lib/input.ts'
import { input } from '../lib/runtime.ts'
import { newSnap, get, set, useStore } from '../lib/store.ts'
import { rectOf } from '../lib/rect.ts'
import { Icon, ItemIcon } from './Icon.tsx'
import { ArmButton, ReloadButton, SwapButton } from './Arms.tsx'

const R = 46
/** Past this much of the base radius the knob pulls into a sprint, and the ring lights up. */
const SPRINT = 1.3
export function MoveStick() {
  const [knob, setKnob] = useState({ x: 0, y: 0, run: false })
  const id = useRef<number | null>(null)
  const out = input.stick
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return
    const r = rectOf(e.currentTarget)
    const k = r.width * 0.37
    let x = (e.clientX - r.left - r.width / 2) / k
    let y = (e.clientY - r.top - r.height / 2) / k
    const d = Math.hypot(x, y)
    // Pulled well past the edge of the base: run
    const run = d > SPRINT
    if (d > 1) { x /= d; y /= d }
    out.x = x
    out.y = y
    input.sprint = run
    setKnob({ x: x * (run ? 1.25 : 1), y: y * (run ? 1.25 : 1), run })
  }
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current) return
    id.current = null
    out.x = out.y = 0
    input.sprint = false
    setKnob({ x: 0, y: 0, run: false })
  }
  // Opening the phone can take the stick away mid-push
  useEffect(() => () => { out.x = out.y = 0; input.sprint = false }, [out])
  return (
    <div className={knob.run ? 'stick run' : 'stick'} role="application" aria-label="Move. Pull far to sprint"
      onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <i style={{ transform: `translate(${knob.x * R}px, ${knob.y * R}px)` }}>{knob.run && <Icon n="run" size={22} />}</i>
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
  const on = useStore((s) => aiming() && (s.hold ? (gunNow()?.scope ?? 0) > 0 : false))
  const scope = useStore((s) => s.scope)
  const touch = useStore((s) => s.touch)
  return on ? <button className="round" aria-label="Scope" title="Scope (Z or right click)" aria-pressed={scope} onClick={toggleScope}><Icon n="scope" size={28} />{!touch && <kbd>Z</kbd>}</button> : null
}

/** Bottom right on every screen. */
export function PhoneButton() {
  const phone = useStore((s) => s.phone)
  const unread = useStore((s) => s.unreadDm + s.snaps.filter((x) => newSnap(x, s.seenSnaps)).length)
  const touch = useStore((s) => s.touch)
  return <button className="round" data-tour="phone" aria-label="Phone" title="Phone (P)" aria-pressed={phone !== null} onClick={() => set({ phone: get().phone ? null : 'home', bag: false })}><Icon n="phone" size={26} />{unread > 0 && !phone && <em>{unread}</em>}{!touch && <kbd>P</kbd>}</button>
}

/** Under water nobody shoots, so there the place of the arm button is for going down. Up is the jump button. */
function ArmOrDown() {
  const under = useStore((s) => !!s.dives[s.myId])
  const stop = () => { input.down = false }
  if (!under) return <ArmButton />
  return <button className="round small" aria-label="Swim down" onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.down = true }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}><span className="turned"><Icon n="jump" size={22} /></span></button>
}
/**
 * The right-hand cluster on touch screens: jump in the middle, everything else on two arcs above and to
 * its left. Each button has a slot of its own, so nothing moves when another one comes or goes.
 */
export function TouchControls() {
  const phone = useStore((s) => s.phone)
  const bag = useStore((s) => s.bag)
  const emotes = useStore((s) => s.emotes)
  const typing = useStore((s) => s.typing)
  const war = useStore(inMatch)
  const armed = useStore((s) => s.armed)
  if (phone === 'edit') return null
  return (
    <>
      <MoveStick />
      {phone !== 'camera' && phone !== 'booth' && (
        <div className="touch-buttons">
          <div className="slot s-scope">{!phone && <ScopeButton />}</div>
          <div className="slot s-use">{!phone && <UseButton />}</div>
          <div className="slot s-phone"><PhoneButton /></div>
          <div className="slot s-chat"><button className="round small" data-tour="chat" aria-label="Chat" aria-pressed={typing} onClick={() => set({ typing: !typing, phone: null, bag: false, emotes: false })}><Icon n="chat" size={22} /></button></div>
          {/* In a match the bag and emotes step aside, and the gun swap takes the bag's place */}
          {/* In arm mode (always, in a match) the bag and emotes step aside for swap and reload */}
          <div className="slot s-bag">{armed ? !phone && !war && <SwapButton />
            : <button className="round small" data-tour="bag" aria-label="Bag" aria-pressed={!!bag} onClick={() => set({ bag: !bag, phone: null, emotes: false, typing: false })}><Icon n="bag" size={22} /></button>}</div>
          <div className="slot s-emotes">{armed ? !phone && <ReloadButton /> : !war && <button className="round small" data-tour="emotes" aria-label="Emotes" aria-pressed={emotes} onClick={() => set({ emotes: !emotes, bag: false, phone: null, typing: false })}><Icon n="smile" size={22} /></button>}</div>
          <div className="slot s-arm">{!phone && <ArmOrDown />}</div>
          <button className="round big s-jump" aria-label="Jump"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.jump = true; input.jumpHeld = true }}
            onPointerUp={() => { input.jumpHeld = false }} onPointerCancel={() => { input.jumpHeld = false }} onLostPointerCapture={() => { input.jumpHeld = false }}><Icon n="jump" size={32} /></button>
        </div>
      )}
    </>
  )
}
