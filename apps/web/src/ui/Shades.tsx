import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import { Icon } from './Icon.tsx'

/** Lets a mouse move a sideways row: the wheel scrolls it, and it can be grabbed and dragged. Touch does this by itself. */
export function useSideways(ref: RefObject<HTMLElement | null>) {
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // Not a React handler: those are passive and cannot keep the page behind from scrolling
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      const was = el.scrollLeft
      el.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1)
      // At either end the wheel goes back to scrolling the list
      if (el.scrollLeft !== was) e.preventDefault()
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [ref])
  return {
    onPointerDown: (e: PointerEvent) => { drag.current = e.pointerType === 'mouse' && e.button === 0 ? { x: e.clientX, left: ref.current!.scrollLeft, moved: false } : null },
    onPointerMove: (e: PointerEvent) => {
      const d = drag.current
      if (!d) return
      if (!e.buttons) return void (drag.current = null)
      if (!d.moved && Math.abs(e.clientX - d.x) < 5) return
      if (!d.moved) { d.moved = true; ref.current!.setPointerCapture(e.pointerId) }
      ref.current!.scrollLeft = d.left - (e.clientX - d.x)
    },
    // Letting go after a drag is not a click on whatever is under the mouse
    onClickCapture: (e: { stopPropagation: () => void }) => { if (drag.current?.moved) e.stopPropagation(); drag.current = null },
  }
}

/** The colors of a piece in one row that stays in view, with a picker for any other color. */
export function Shades({ list, value, picking, setPicking, onPick }: { list: readonly string[]; value: string; picking: boolean; setPicking: (v: boolean) => void; onPick: (c: string) => void }) {
  const row = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState([false, false])
  const grab = useSideways(row)
  const look = () => {
    const el = row.current!
    const next = [el.scrollLeft > 2, el.scrollLeft < el.scrollWidth - el.clientWidth - 2]
    setMore((was) => (was[0] === next[0] && was[1] === next[1] ? was : next))
  }
  useEffect(() => {
    const el = row.current!
    const on = el.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (on) el.scrollLeft = on.offsetLeft - el.offsetLeft - el.clientWidth / 2
    look()
    const watch = new ResizeObserver(look)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const go = (way: number) => row.current!.scrollBy({ left: way * row.current!.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <ShadeBar>
      <div className="shade-row">
        <CustomButton list={list} value={value} picking={picking} setPicking={setPicking} />
        <div className={`shades${more[0] ? ' before' : ''}${more[1] ? ' after' : ''}`} ref={row} onScroll={look} {...grab}>
          {list.map((c, i) => <button key={c} style={{ background: c }} aria-label={`Color ${i + 1}`} aria-pressed={c === value} onClick={() => onPick(c)} />)}
        </div>
        {(more[0] || more[1]) && <>
          <button className="shade-go" aria-label="Earlier colors" disabled={!more[0]} onClick={() => go(-1)}><Icon n="back" size={16} /></button>
          <button className="shade-go next" aria-label="More colors" disabled={!more[1]} onClick={() => go(1)}><Icon n="back" size={16} /></button>
        </>}
      </div>
      {picking && <Picker value={value} onPick={onPick} close={() => setPicking(false)} />}
    </ShadeBar>
  )
}

/** Stays at the top of the closet while the pieces scroll under it. */
export const ShadeBar = ({ children }: { children: ReactNode }) => <div className="shade-bar">{children}</div>

/** Opens the picker. Shows the color itself once it is one that is not on the list. */
export function CustomButton({ list, value, picking, setPicking }: { list: readonly string[]; value: string; picking: boolean; setPicking: (v: boolean) => void }) {
  const own = !list.includes(value)
  return <button className="shade-own" aria-label="Pick your own color" title="Pick your own color" aria-expanded={picking} aria-pressed={own} onClick={() => setPicking(!picking)}><i style={own ? { background: value } : undefined}>{!own && <Icon n="plus" size={16} />}</i></button>
}

/** New shapes are built for every color, so a drag passes on about ten a second and always the last one. */
const EVERY_MS = 90
export function Picker({ value, onPick, close }: { value: string; onPick: (c: string) => void; close: () => void }) {
  const [color, setColor] = useState(value)
  const pick = useRef(onPick)
  pick.current = onPick
  const wait = useRef<{ timer: number; next: string | null }>({ timer: 0, next: null })
  const sent = useRef(value)
  const flush = () => {
    const w = wait.current
    w.timer = 0
    if (w.next === null) return
    sent.current = w.next
    w.next = null
    pick.current(sent.current)
    w.timer = window.setTimeout(flush, EVERY_MS)
  }
  const change = (c: string) => {
    // The box also takes the short form, #abc
    const full = (c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c).toLowerCase()
    // As it came: the box would swap #abc for the long form in the middle of typing
    setColor(c)
    wait.current.next = full
    if (!wait.current.timer) flush()
  }
  // A color from the row, or the dice, moves the picker too
  useEffect(() => { if (value !== sent.current) { sent.current = value; setColor(value) } }, [value])
  useEffect(() => () => { clearTimeout(wait.current.timer); if (wait.current.next !== null) pick.current(wait.current.next) }, [])
  return (
    <div className="picker" role="group" aria-label="Your own color">
      <HexColorPicker color={color} onChange={change} />
      <div className="picker-side">
        <i style={{ background: color }} />
        <HexColorInput color={color} onChange={change} prefixed aria-label="Color code" spellCheck={false} autoComplete="off" />
        <button className="btn" onClick={close}>Done</button>
      </div>
    </div>
  )
}
