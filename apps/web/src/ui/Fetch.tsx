import { useEffect, useRef, useState } from 'react'
import { endFetch, endPull, letFly, pull, pullTo, startFetch } from '../lib/clover.ts'
import { useStore } from '../lib/store.ts'

/**
 * Throwing the stick for Clover, like a slingshot: put a finger or the mouse down anywhere on the view, pull back,
 * aim, and let go. It lies under the other buttons, so walking and stopping still work.
 */
export function FetchPull() {
  const on = useStore((s) => s.fetch === 'aim')
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const [band, setBand] = useState<{ x: number; y: number; dx: number; dy: number; power: number } | null>(null)
  const drop = () => { from.current = null; setBand(null) }
  useEffect(() => {
    if (!on) return
    // Esc lets go without throwing
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (from.current) { drop(); endPull() } else endFetch() } }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); drop(); endPull() }
  }, [on])
  if (!on) return null
  return (
    <div className="fetch-pull" aria-hidden
      onPointerDown={(e) => {
        if (from.current || e.button !== 0) return
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (f?.id !== e.pointerId) return
        const [dx, dy] = [e.clientX - f.x, e.clientY - f.y]
        pullTo(dx, dy)
        const box = e.currentTarget.getBoundingClientRect()
        // The page may be drawn larger or smaller than it is laid out
        const k = e.currentTarget.offsetWidth / box.width
        setBand({ x: (f.x - box.left) * k, y: (f.y - box.top) * k, dx: dx * k, dy: dy * k, power: pull.power })
      }}
      onPointerUp={(e) => { if (from.current?.id === e.pointerId) { drop(); letFly() } }}
      onPointerCancel={(e) => { if (from.current?.id === e.pointerId) { drop(); endPull() } }}>
      {band && (
        <svg style={{ left: band.x, top: band.y }}>
          <circle r="13" className="post" />
          <line x2={band.dx} y2={band.dy} strokeWidth={9 - band.power * 5} />
          <g transform={`translate(${band.dx} ${band.dy})`}>
            <circle r="26" className="grip" />
            <circle r="26" className="power" pathLength="1" strokeDasharray={`${band.power} 1`} transform="rotate(-90)" />
          </g>
        </svg>
      )}
    </div>
  )
}

/** What the game of fetch is waiting for, and the way out of it. */
export function FetchPill() {
  const on = useStore((s) => s.fetch)
  if (!on) return null
  return (
    <div className="ride-seat in-tent fetch-bar" role="group" aria-label="Fetch with Clover">
      <span role="status">{on === 'aim' ? 'Pull back, aim and let go' : on === 'run' ? 'Clover is after it!' : 'Clover brought it back!'}</span>
      {on === 'wait' && <button className="btn primary" onClick={startFetch}>Throw again</button>}
      {on !== 'run' && <button className="btn" onClick={endFetch}>{on === 'wait' ? 'Leave' : 'Stop'}</button>}
    </div>
  )
}
