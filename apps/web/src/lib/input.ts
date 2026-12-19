import { useEffect } from 'react'
import { aiming, armWith, equip, gunNow, inMatch, nextGun, reload, scoped, toggleArms, toggleLight, toggleScope, useHeld } from './actions.ts'
import { isWeapon } from '@winter-fest/shared'
import { EXIT_ASK_MS, EXIT_RIDES, askExit, emergencyExit, exitAsk, leaveSeat, seat } from './fun.ts'
import { droneSnapshot, drone, stopDrone, toggleRecording } from './drone.ts'
import { leavePod, onPod } from './pods.ts'
import { LENS_RANGE, cam, input } from './runtime.ts'
import { get, set, uiBusy } from './store.ts'
import { openOutfits } from '../ui/Editor.tsx'

const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'])
const typing = (t: EventTarget | null) => t instanceof HTMLElement && ((t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range') || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)

/** Straight away if the box is there, otherwise once React has drawn it. */
export const focusChat = () => {
  const box = () => document.getElementById('chat-input')
  if (box()) box()!.focus()
  else requestAnimationFrame(() => box()?.focus())
}

export function turn(dx: number, dy: number) {
  // The picture moves as fast under the finger through the scope as without it
  const k = scoped() ? cam.zoom : 1
  dx /= k
  dy /= k
  cam.yaw -= dx
  cam.pitch = Math.max(-1.1, Math.min(1.25, cam.pitch + dy))
}
export const zoom = (f: number) => {
  // The phone camera zooms a little, in and out
  if (cam.photo) cam.lens = Math.max(LENS_RANGE[0], Math.min(LENS_RANGE[1], cam.lens / f))
  else if (scoped()) cam.zoom = Math.max(1.5, Math.min(gunNow()?.scope ?? 2, cam.zoom / f))
  else cam.dist = Math.max(2, Math.min(16, cam.dist * f))
}

/** Keyboard shortcuts, plus drag to look, wheel and pinch to zoom on the world itself. */
export function useControls(surface: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (drone.on && !typing(e.target) && !get().modal) {
        // Flying the drone: its own keys, and none of the game's
        if (e.key === 'Escape') return stopDrone()
        if (e.repeat) return
        if (e.code === 'KeyF') return void droneSnapshot()
        if (e.code === 'KeyR') return toggleRecording()
        if (MOVE.has(e.code) || ['KeyE', 'KeyQ', 'KeyC'].includes(e.code)) { input.keys.add(e.code); e.preventDefault() }
        return
      }
      if (e.key === 'Escape') {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        const s = get()
        // With nothing open, Esc steps off a Gel Blaster pod, or a locked ride seat
        if (!s.modal && !s.phone && !s.bag && seat.on && (seat.on.lock || EXIT_RIDES.includes(seat.on.kind))) {
          if (onPod()) return leavePod()
          // A ride asks first; Esc again says yes
          if (EXIT_RIDES.includes(seat.on.kind)) return performance.now() - exitAsk.at < EXIT_ASK_MS ? emergencyExit() : askExit()
          return void leaveSeat(true)
        }
        return set({ modal: null, phone: null, bag: false })
      }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      // Tab shows and hides the player list, instead of moving focus around the page
      if (e.code === 'Tab' && get().phase === 'play' && !get().modal && !get().editing) {
        e.preventDefault()
        if (!e.repeat) set({ roster: !get().roster })
        return
      }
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
      else if (e.code === 'KeyF') {
        if (aiming()) input.fire = true
        else if (!s.phone) useHeld()
      }
      else if (e.code === 'KeyZ') toggleScope()
      else if (e.code === 'KeyQ') nextGun()
      else if (e.code === 'KeyP') set({ phone: s.phone ? null : 'home', bag: false })
      else if (e.code === 'KeyL') toggleLight()
      else if (e.code === 'KeyB') { if (!inMatch(s)) set({ bag: !s.bag, phone: null }) }
      else if (e.code === 'Slash' || e.code === 'Enter' || e.code === 'KeyT') {
        e.preventDefault()
        set({ chatOpen: true })
        focusChat()
      }
      else if (e.code === 'KeyM') set({ phone: s.phone === 'map' ? null : 'map', bag: false })
      else if (e.code === 'KeyC') set({ phone: s.phone === 'camera' ? null : 'camera', bag: false })
      else if (e.code === 'KeyN') set({ phone: s.phone === 'messages' ? null : 'messages', bag: false })
      else if (e.code === 'KeyK') set({ phone: s.phone === 'contacts' ? null : 'contacts', bag: false })
      else if (e.code === 'KeyO') openOutfits()
      else if (e.code === 'KeyG') { if (!inMatch(s)) set({ emotes: !s.emotes }) }
      // X: arm mode on and off. Something from the bag in hand goes away first
      else if (e.code === 'KeyX') { if (s.hold && !s.armed) equip(s.hold); else if (!inMatch(s)) toggleArms() }
      else if (e.code === 'KeyR') reload()
      else if (e.code === 'KeyV') set({ editing: true, phone: null, bag: false })
      else if (e.code === 'KeyH') set({ modal: { k: 'keys' } })
      // In a match 1 and 2 are the primary and the melee weapon; otherwise they are the bag's first nine
      else if (inMatch(s) && (e.code === 'Digit1' || e.code === 'Digit2')) armWith(e.code === 'Digit1' ? 'primary' : 'secondary')
      else if (/^Digit[1-9]$/.test(e.code) && !inMatch(s)) {
        const item = s.items.filter((i) => !isWeapon(i))[Number(e.code[5]) - 1]
        if (item) equip(item)
      }
    }
    const up = (e: KeyboardEvent) => {
      input.keys.delete(e.code)
      if (e.code === 'KeyF') input.fire = false
    }
    const clear = () => {
      input.keys.clear()
      input.fire = false
    }
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)

    const el = surface.current!
    const fingers = new Map<number, { x: number; y: number }>()
    // The pointer that holds the trigger. A mouse fires at once; a finger has to rest first, so a swipe only looks around.
    let trigger: number | null = null
    let press = 0
    let travel = 0
    const pd = (e: PointerEvent) => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      // The joystick appears for touch laptops and tablets the moment a finger is used
      if (e.pointerType === 'touch' && !get().touch) set({ touch: true })
      clearTimeout(press)
      travel = 0
      // A match is first person: on a computer the mouse is the aim, so it is captured until Esc
      if (e.pointerType === 'mouse' && inMatch() && document.pointerLockElement !== el) {
        Promise.resolve(el.requestPointerLock?.()).catch(() => {})
      }
      if (!aiming() || e.button !== 0 || fingers.size > 1) return
      const pull = () => {
        trigger = e.pointerId
        input.fire = true
      }
      if (e.pointerType === 'mouse') pull()
      else press = window.setTimeout(() => travel < 12 && pull(), 220)
    }
    const pm = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId)
      if (!f) return
      const before = spread()
      const dx = e.clientX - f.x
      const dy = e.clientY - f.y
      f.x = e.clientX
      f.y = e.clientY
      travel += Math.hypot(dx, dy)
      if (fingers.size === 1) turn(dx * 0.005, dy * 0.004)
      else if (before) zoom(before / (spread() || before))
    }
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const pu = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      clearTimeout(press)
      // A right click swaps views; a right drag only looks around
      if (e.button === 2 && e.pointerType === 'mouse' && e.type === 'pointerup' && travel < 6 && el.contains(e.target as Node)) toggleScope()
      if (e.pointerId !== trigger) return
      trigger = null
      input.fire = false
    }
    // With the mouse captured, its movement turns the view
    const look = (e: MouseEvent) => {
      if (document.pointerLockElement === el) turn(e.movementX * 0.0022, e.movementY * 0.0018)
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom(Math.exp(e.deltaY * 0.001))
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', pd)
    addEventListener('pointermove', pm)
    addEventListener('pointerup', pu)
    addEventListener('pointercancel', pu)
    addEventListener('mousemove', look)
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
      removeEventListener('mousemove', look)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', menu)
      clearTimeout(press)
      clear()
    }
  }, [surface])
}
