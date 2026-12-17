import { useEffect } from 'react'
import { equip, useHeld } from './actions.ts'
import { cam, input } from './runtime.ts'
import { get, set, uiBusy } from './store.ts'

const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'])
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)

/** Straight away if the box is there, otherwise once React has drawn it. */
export const focusChat = () => {
  const box = () => document.getElementById('chat-input')
  if (box()) box()!.focus()
  else requestAnimationFrame(() => box()?.focus())
}

export function turn(dx: number, dy: number) {
  cam.yaw -= dx
  cam.pitch = Math.max(-1.1, Math.min(1.25, cam.pitch + dy))
}
export const zoom = (f: number) => { cam.dist = Math.max(2, Math.min(16, cam.dist * f)) }

/** Keyboard shortcuts, plus drag to look, wheel and pinch to zoom on the world itself. */
export function useControls(surface: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        return set({ modal: null, phone: null, bag: false })
      }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      if (uiBusy()) return
      // Space and Enter on a focused button should press the button
      if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return
      if (MOVE.has(e.code)) {
        input.keys.add(e.code)
        // A tap shorter than one frame should still jump
        if (e.code === 'Space' && !e.repeat) input.jump = true
        return e.preventDefault()
      }
      if (e.repeat) return
      const s = get()
      if (e.code === 'KeyE') s.prompt?.run()
      else if (e.code === 'KeyF') useHeld()
      else if (e.code === 'KeyP') set({ phone: s.phone ? null : 'home', bag: false })
      else if (e.code === 'KeyB') set({ bag: !s.bag, phone: null })
      else if (e.code === 'Slash' || e.code === 'Enter') {
        e.preventDefault()
        set({ chatOpen: true })
        focusChat()
      } else if (/^Digit[1-5]$/.test(e.code)) {
        const item = s.items[Number(e.code[5]) - 1]
        if (item) equip(item)
      }
    }
    const up = (e: KeyboardEvent) => void input.keys.delete(e.code)
    const clear = () => input.keys.clear()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)

    const el = surface.current!
    const fingers = new Map<number, { x: number; y: number }>()
    const pd = (e: PointerEvent) => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      // Joysticks appear for touch laptops and tablets the moment a finger is used
      if (e.pointerType === 'touch' && !get().touch) set({ touch: true })
    }
    const pm = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId)
      if (!f) return
      const before = spread()
      const dx = e.clientX - f.x
      const dy = e.clientY - f.y
      f.x = e.clientX
      f.y = e.clientY
      if (fingers.size === 1) turn(dx * 0.005, dy * 0.004)
      else if (before) zoom(before / (spread() || before))
    }
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const pu = (e: PointerEvent) => void fingers.delete(e.pointerId)
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom(Math.exp(e.deltaY * 0.001))
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', pd)
    addEventListener('pointermove', pm)
    addEventListener('pointerup', pu)
    addEventListener('pointercancel', pu)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('contextmenu', menu)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', clear)
      el.removeEventListener('pointerdown', pd)
      removeEventListener('pointermove', pm)
      removeEventListener('pointerup', pu)
      removeEventListener('pointercancel', pu)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', menu)
      input.keys.clear()
    }
  }, [surface])
}
