import { useEffect } from 'react'
import { aiming, armWith, equip, gunNow, inMatch, nextGun, reload, scoped, toggleArms, toggleLight, toggleScope, useHeld } from './actions.ts'
import { SPELL_IDS } from '@winter-fest/shared'
import { carried } from './bag.ts'
import { turnMove } from './camp.ts'
import { castAtSpot, chooseSpell, isMagician, myPower, toggleFly, usePower } from './magic.ts'
import { diving, goUnder, swimming } from './dive.ts'
import { craftOff } from './river.ts'
import { EXIT_ASK_MS, EXIT_RIDES, askExit, emergencyExit, exitAsk, leaveSeat, seat } from './fun.ts'
import { FILM, droneSnapshot, drone, setTrackMode, steer, stopDrone, toggleRecording, track, untrack, upright, zoomDrone, dollyZoom, levelDrone, setHd, setRealistic, minimizeDrone, openDrone } from './drone.ts'
import { leavePod, onPod } from './pods.ts'
import { inEyes } from './firstPerson.ts'
import { portrait } from './portrait.ts'
import { setLens } from './lens.ts'
import { cam, input } from './runtime.ts'
import { get, isBare, set, setBare, toggleFpv, toggleMouseLook, uiBusy } from './store.ts'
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
  // The picture moves as fast under the finger through the scope or a long lens as without it
  // The drone turns slowly, like a film camera
  const k = drone.on ? Math.max(1, drone.lens) / FILM.turn : scoped() ? cam.zoom : cam.photo && !cam.selfie ? Math.max(1, cam.lens) : 1
  dx /= k
  dy /= k
  if (drone.on) [dx, dy] = upright(dx, dy)
  if (drone.on && drone.target) return steer(dx, dy)
  cam.yaw -= dx
  // Your own eyes look further up and down than a camera behind you can go
  const [up, down] = inEyes() ? [-1.45, 1.4] : [-1.1, 1.25]
  cam.pitch = Math.max(up, Math.min(down, cam.pitch + dy))
}
/** Mouse turns still to come. Mouse news arrives in uneven lumps, so each frame takes a share of it and the view glides. */
const pending = { x: 0, y: 0 }
/** How quickly, a second: softer for looking around, tighter for aiming. */
const GLIDE = { look: 15, aim: 26 }
export function glideLook(dt: number) {
  // The photobooth has its own fixed view
  if (cam.booth || Math.abs(pending.x) + Math.abs(pending.y) < 1e-5) return void (pending.x = pending.y = 0)
  const k = 1 - Math.exp(-(aiming() ? GLIDE.aim : GLIDE.look) * dt)
  const x = pending.x * k
  const y = pending.y * k
  pending.x -= x
  pending.y -= y
  turn(x, y)
}
const swing = (dx: number, dy: number) => { pending.x += dx; pending.y += dy }
export const zoom = (f: number) => {
  if (drone.on) return zoomDrone(f)
  if (cam.photo) setLens(cam.lens / f)
  else if (scoped()) cam.zoom = Math.max(1.5, Math.min(gunNow()?.scope ?? 2, cam.zoom / f))
  else if (!inEyes()) cam.dist = Math.max(2, Math.min(16, cam.dist * f))
}

/** Moving the mouse across the whole window turns the view this far round, and this far up or down (radians). */
const HOVER = { yaw: Math.PI, pitch: 1.6 }
/** The view keeps turning while the mouse rests this near the left or right side (share of the width), up to this fast (radians a second).
 * It waits a moment (seconds) first, so passing the side on the way to a button does not spin you round. */
const EDGE = { band: 0.07, speed: 2, wait: 0.25 }
/** The free mouse steers the view, except while something is open that needs it. A match captures the mouse instead. */
const mouseLooks = () => {
  const s = get()
  // While the drone tracks something the mouse is free for its buttons; dragging still steers
  if (drone.on && (drone.target || s.droneList)) return false
  // Aiming a spell, the view holds still so the player stays under the mouse. Dragging still looks around
  if (s.wand) return false
  // The same while you pull back to throw a stick
  if (s.fetch === 'aim') return false
  return s.mouseLook && !uiBusy() && !cam.booth && !inMatch(s) && (!s.phone || s.phone === 'camera') && !s.bag && !s.emotes && !typing(document.activeElement)
}

/** Keyboard shortcuts, plus the mouse or a drag to look, wheel and pinch to zoom on the world itself. */
export function useControls(surface: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Writing in the chat while flying: Esc only leaves the box, and no letter flies the drone
      if (drone.on && typing(e.target) && !get().modal) {
        if (e.key === 'Escape') { (e.target as HTMLElement).blur(); set({ typing: false }) }
        return
      }
      if (drone.on && !get().modal) {
        // Flying the drone: its own keys, and none of the game's
        if (e.key === 'Escape') return stopDrone()
        if (e.repeat) return
        // Enter still presses a button reached with Tab
        if (e.code === 'KeyT' || e.code === 'Slash' || (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement))) {
          e.preventDefault()
          set({ chatOverlay: true })
          return focusChat()
        }
        if (e.code === 'KeyM') return minimizeDrone()
        if (e.code === 'KeyF') return void droneSnapshot()
        if (e.code === 'KeyR') return toggleRecording()
        if (e.code === 'KeyG') { e.preventDefault(); return set({ droneList: !get().droneList }) }
        if (e.code === 'KeyX') return untrack()
        if (e.code === 'KeyB') return void (drone.soft = !drone.soft)
        if (e.code === 'KeyL') return levelDrone()
        if (e.code === 'KeyN') return setHd(!get().droneHd)
        if (e.code === 'KeyP') return setRealistic(get().quality !== 'ultra')
        if (e.code === 'KeyI') return dollyZoom(1)
        if (e.code === 'KeyO') return dollyZoom(-1)
        if (drone.target && /^Digit[123]$/.test(e.code)) return setTrackMode((['aim', 'follow', 'orbit'] as const)[Number(e.code[5]) - 1])
        if (MOVE.has(e.code) || ['KeyE', 'KeyQ', 'KeyC', 'KeyZ', 'KeyV', 'KeyJ', 'KeyK', 'KeyY', 'KeyH'].includes(e.code)) { input.keys.add(e.code); e.preventDefault() }
        return
      }
      if (e.key === 'Escape') {
        const wrote = typing(e.target)
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        const s = get()
        if (isBare(s) && !s.modal && !wrote) return setBare(false)
        // With nothing open, Esc steps off a Gel Blaster pod, or a locked ride seat
        if (!s.modal && !s.phone && !s.bag && seat.on && (seat.on.lock || EXIT_RIDES.includes(seat.on.kind))) {
          if (onPod()) return leavePod()
          if (seat.on.kind === 'craft') return craftOff()
          // A ride asks first; Esc again says yes
          if (EXIT_RIDES.includes(seat.on.kind)) return performance.now() - exitAsk.at < EXIT_ASK_MS ? emergencyExit() : askExit()
          return void leaveSeat(true)
        }
        if (!s.modal && !s.phone && !s.bag && s.moving) return set({ moving: null })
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
      // C goes under water, and further down while it is held
      if (e.code === 'KeyC' && swimming()) {
        if (diving()) input.keys.add(e.code)
        else if (!e.repeat) goUnder()
        return
      }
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
      // X: arm mode on and off. A weapon takes the place of anything from the bag in hand
      else if (e.code === 'KeyX') { if (!inMatch(s)) toggleArms() }
      else if (e.code === 'KeyU') { if (!inMatch(s)) toggleMouseLook() }
      else if (e.code === 'Backquote') { if (!inMatch(s)) toggleFpv() }
      else if (e.code === 'KeyI') { if (!inMatch(s)) setBare(!s.hideUi) }
      // Lalruanga: Y flies, J opens the spells and the digits pick one. For the other legends J is their power
      else if (e.code === 'KeyY' && isMagician(s)) toggleFly()
      else if (e.code === 'KeyJ' && isMagician(s)) { if (!inMatch(s)) set({ spells: !s.spells, wand: null }) }
      else if (e.code === 'KeyJ' && myPower(s)) usePower()
      else if (e.code === 'Escape' && s.wand) set({ wand: null })
      else if (s.spells && isMagician(s) && /^Digit[1-6]$/.test(e.code)) chooseSpell(SPELL_IDS[Number(e.code[5]) - 1])
      else if (e.code === 'KeyR') { if (s.moving) turnMove(); else reload() }
      else if (e.code === 'KeyV') set({ editing: true, phone: null, bag: false })
      else if (e.code === 'Digit0' && drone.mini) openDrone()
      else if (e.code === 'KeyH') set({ modal: { k: 'keys' } })
      // In arm mode (always, in a match) 1 and 2 are the primary and the melee weapon; otherwise they are the bag's first nine
      else if ((s.armed || inMatch(s)) && (e.code === 'Digit1' || e.code === 'Digit2')) armWith(e.code === 'Digit1' ? 'primary' : 'secondary')
      else if (/^Digit[1-9]$/.test(e.code) && !s.armed && !inMatch(s)) {
        const item = carried(s)[Number(e.code[5]) - 1]
        if (item) equip(item)
      }
    }
    const up = (e: KeyboardEvent) => {
      input.keys.delete(e.code)
      if (e.code === 'KeyF') input.fire = false
    }
    const clear = () => {
      input.keys.clear()
      input.down = false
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
    let pinched = false
    // The last tap on the world, to know a double tap
    let tap = { at: -Infinity, x: 0, y: 0 }
    const pd = (e: PointerEvent) => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      pinched = fingers.size > 1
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
    // Where the free mouse is, and whether it is over the world rather than a button. Null when it is off the page.
    let mouse: { x: number; y: number; world: boolean } | null = null
    const hover = (dx: number, dy: number) => { const k = get().mouseSpeed / 100; swing((dx / innerWidth) * HOVER.yaw * k, (dy / innerHeight) * HOVER.pitch * k) }
    const pm = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId)
      const was = mouse
      if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY, world: el.contains(e.target as Node) }
      if (!f) {
        if (was && mouse?.world && e.pointerType === 'mouse' && mouseLooks()) hover(mouse.x - was.x, mouse.y - was.y)
        return
      }
      const before = spread()
      const dx = e.clientX - f.x
      const dy = e.clientY - f.y
      f.x = e.clientX
      f.y = e.clientY
      travel += Math.hypot(dx, dy)
      // Holding the trigger keeps the aim as steady as before the press
      if (e.pointerType === 'mouse' && aiming() && get().mouseLook) hover(dx, dy)
      else if (fingers.size === 1) (e.pointerType === 'mouse' ? swing : turn)(dx * 0.005, dy * 0.004)
      else if (before) zoom(before / (spread() || before))
    }
    // At the side of the window the mouse can go no further, so the view turns on by itself
    let raf = 0
    let last = performance.now()
    let rested = 0
    let spin = 0
    const edge = (now: number) => {
      raf = requestAnimationFrame(edge)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!mouse?.world || !document.hasFocus() || !mouseLooks()) return void (rested = spin = 0)
      const band = innerWidth * EDGE.band
      const deep = Math.max(0, 1 - mouse.x / band) - Math.max(0, 1 - (innerWidth - mouse.x) / band)
      rested = deep ? rested + dt : 0
      const to = rested > EDGE.wait ? -Math.sign(deep) * Math.min(1, Math.abs(deep)) * EDGE.speed * (get().mouseSpeed / 100) : 0
      // Gathers speed and comes to rest gently
      spin += (to - spin) * (1 - Math.exp(-(to ? 5 : 12) * dt))
      if (Math.abs(spin) > 0.001) swing(spin * dt, 0)
    }
    raf = requestAnimationFrame(edge)
    const away = () => { mouse = null }
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const pu = (e: PointerEvent) => {
      const ours = fingers.delete(e.pointerId)
      clearTimeout(press)
      // A right click swaps views; a right drag only looks around
      if (e.button === 2 && e.pointerType === 'mouse' && e.type === 'pointerup' && travel < 6 && el.contains(e.target as Node)) toggleScope()
      // Flying the drone, a click or a tap locks on to what is there
      if (drone.on && ours && !pinched && e.button === 0 && e.type === 'pointerup' && travel < 6 && !uiBusy()) {
        track(drone.pick?.(e.clientX, e.clientY) ?? null)
        set({ droneList: false })
      }
      // With the buttons hidden, a double tap or double click brings them back. With a mouse on the trigger, clicks are shots
      if (isBare() && !drone.on && !get().wand && ours && !pinched && e.button === 0 && e.type === 'pointerup' && travel < 10 && !(aiming() && e.pointerType === 'mouse')) {
        const twice = e.timeStamp - tap.at < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 48
        tap = { at: twice ? -Infinity : e.timeStamp, x: e.clientX, y: e.clientY }
        if (twice) setBare(false)
      }
      // Portrait mode: a tap says what should be sharp
      if (portrait.on && cam.photo && ours && !pinched && e.button === 0 && e.type === 'pointerup' && travel < 10) portrait.tapped?.(e.clientX, e.clientY)
      // With a spell in hand, a tap or a click picks who it is for. A drag still only looks around
      if (get().wand && ours && !pinched && e.button === 0 && e.type === 'pointerup' && travel < 10) castAtSpot(e.clientX, e.clientY, e.pointerType === 'touch' ? 44 : 22)
      if (e.pointerId !== trigger) return
      trigger = null
      input.fire = false
    }
    // With the mouse captured, its movement turns the view
    const look = (e: MouseEvent) => {
      const k = get().mouseSpeed / 100
      if (document.pointerLockElement === el) turn(e.movementX * 0.0022 * k, e.movementY * 0.0018 * k)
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
    document.documentElement.addEventListener('mouseleave', away)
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
      document.documentElement.removeEventListener('mouseleave', away)
      cancelAnimationFrame(raf)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', menu)
      clearTimeout(press)
      clear()
    }
  }, [surface])
}
