import { useRef, useState } from 'react'
import { useHeld } from '../lib/actions.ts'
import { input } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'

const R = 46
function Stick({ out, label, side }: { out: { x: number; y: number }; label: string; side: 'left' | 'right' }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const id = useRef<number | null>(null)
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return
    const r = e.currentTarget.getBoundingClientRect()
    let x = (e.clientX - r.left - r.width / 2) / R
    let y = (e.clientY - r.top - r.height / 2) / R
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
  return (
    <div className={`stick ${side}`} role="application" aria-label={label}
      onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <i style={{ transform: `translate(${knob.x * R}px, ${knob.y * R}px)` }} />
      <span>{side === 'left' ? 'Move' : 'Look'}</span>
    </div>
  )
}

export function TouchControls() {
  const hold = useStore((s) => s.hold)
  const photo = useStore((s) => s.phone === 'camera')
  return (
    <>
      <Stick side="left" label="Move" out={input.stick} />
      <Stick side="right" label="Look around" out={input.look} />
      {!photo && (
        <div className="touch-buttons">
          {hold && <button className="round" aria-label="Use item" onClick={useHeld}><ItemIcon item={hold} /></button>}
          <button className="round" aria-label="Jump" onPointerDown={() => { input.jump = true }}><Icon n="jump" size={28} /></button>
        </div>
      )}
    </>
  )
}
