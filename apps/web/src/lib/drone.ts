import * as THREE from 'three'
import { capture, cam, me } from './runtime.ts'
import { saveFile } from './save.ts'
import { set, toast } from './store.ts'

/**
 * The admin's free-roam drone: a camera that flies anywhere over the fest while the avatar waits where
 * it was. Nobody else sees it, and nothing is sent to the server. Snapshots save a still of the view;
 * recording saves the canvas as a video.
 */
export const drone = {
  on: false, pos: new THREE.Vector3(), fast: false,
  /** What the camera shows: where it is, which way it looks and how far it leans, all eased after the controls. */
  eye: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0,
}
/** Speeds in metres a second, and how far it may go: well past the fest, the park and the carnival, and up to a bird's-eye view. */
export const DRONE = { slow: 2.5, fast: 9, up: 1.8, upFast: 5, top: 140, floor: 0.6, reach: 260 }
/** Film feel. `ease` and `look`: how quickly flying and turning follow the controls, lower is softer. `turn`: share of the usual
 * turning. `lean`: the most it tips into a turn or a sideways move (radians). `sway`: how far it floats about (metres).
 * `fov`: a longer lens than the game's, wide and upright screens. */
export const FILM = { ease: 2.6, look: 3.2, turn: 0.45, lean: 0.07, sway: 0.06, fov: 46, fovTall: 60 }

/** The speed asked for, itself eased, and the speed flown: easing twice makes starts and stops soft at both ends. */
const aim = new THREE.Vector3()
const vel = new THREE.Vector3()
const want = new THREE.Vector3()
let yawV = 0
let pitchV = 0
let clock = 0
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

let saved = { yaw: 0, pitch: 0, dist: 0 }
export function startDrone() {
  saved = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }
  // Lifts off from a little behind and above the avatar, looking the same way
  drone.pos.set(me.pos.x + Math.sin(cam.yaw) * 4, me.pos.y + 3.5, me.pos.z + Math.cos(cam.yaw) * 4)
  drone.eye.copy(drone.pos)
  cam.pitch = 0.25
  Object.assign(drone, { yaw: cam.yaw, pitch: cam.pitch, roll: 0 })
  aim.set(0, 0, 0)
  vel.set(0, 5, 0)
  yawV = pitchV = clock = 0
  drone.on = true
  set({ drone: true, modal: null, phone: null, bag: false, emotes: false, typing: false })
}
export function stopDrone() {
  if (rec) stopRecording()
  drone.on = false
  Object.assign(cam, saved)
  set({ drone: false, typing: false })
}

/** One frame of flight: x and z are screen-relative like walking, y is up and down. It gathers speed, glides to a stop and leans into turns. */
export function flyDrone(x: number, z: number, y: number, dt: number, boost = false) {
  // The view swings after the controls and settles without overshooting (a critically damped spring)
  const e = Math.exp(-FILM.look * dt)
  const dy = drone.yaw - cam.yaw
  const ty = (yawV + FILM.look * dy) * dt
  yawV = (yawV - FILM.look * ty) * e
  drone.yaw = cam.yaw + (dy + ty) * e
  const dp = drone.pitch - cam.pitch
  const tp = (pitchV + FILM.look * dp) * dt
  pitchV = (pitchV - FILM.look * tp) * e
  drone.pitch = cam.pitch + (dp + tp) * e

  const quick = drone.fast || boost
  const speed = quick ? DRONE.fast : DRONE.slow
  const sin = Math.sin(drone.yaw)
  const cos = Math.cos(drone.yaw)
  const k = 1 - Math.exp(-FILM.ease * dt)
  // Forward is where the camera looks, along the ground; same turn as walking. Diagonals are no faster.
  const n = speed / Math.max(1, Math.hypot(x, z))
  want.set((x * cos + z * sin) * n, y * (quick ? DRONE.upFast : DRONE.up), (-x * sin + z * cos) * n)
  aim.lerp(want, k)
  vel.lerp(aim, k)
  const p = drone.pos.addScaledVector(vel, dt)
  p.x = THREE.MathUtils.clamp(p.x, -DRONE.reach, DRONE.reach)
  p.z = THREE.MathUtils.clamp(p.z, -DRONE.reach, DRONE.reach)
  p.y = THREE.MathUtils.clamp(p.y, DRONE.floor, DRONE.top)

  drone.eye.copy(p)
  if (still?.matches) return void (drone.roll = 0)
  // Leans the way it slides or turns, and floats a little even when it holds its place
  const side = vel.x * cos - vel.z * sin
  const lean = FILM.lean * Math.tanh(side / 6 - yawV * 0.8)
  drone.roll += (lean - drone.roll) * (1 - Math.exp(-2 * dt))
  clock += dt
  drone.eye.x += Math.sin(clock * 0.53) * FILM.sway
  drone.eye.y += Math.sin(clock * 0.71) * FILM.sway * 0.7
  drone.eye.z += (Math.cos(clock * 0.41) - 1) * FILM.sway
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')

/** A still of the whole view, without any buttons, at photo size. */
export async function droneSnapshot() {
  const canvas = document.querySelector('canvas')
  if (!capture.take || !canvas) return toast('The view is not ready yet.')
  const shot = capture.take(canvas.getBoundingClientRect())
  const blob = await new Promise<Blob | null>((r) => shot.toBlob(r, 'image/jpeg', 0.93))
  if (!blob) return toast('That snapshot did not work. Try again.')
  await saveFile(new File([blob], `winter-fest-drone-${stamp()}.jpg`, { type: 'image/jpeg' }))
}

let rec: { r: MediaRecorder; parts: Blob[]; type: string; at: number } | null = null
export const recordingSince = () => rec?.at ?? 0
/** The first video type this browser can record: MP4 where it can (Safari, newer Chrome), WebM otherwise. */
const videoType = () => ['video/mp4;codecs=avc3', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
export function startRecording() {
  const canvas = document.querySelector('canvas')
  if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) return toast('This browser cannot record video.')
  const type = videoType()
  const r = new MediaRecorder(canvas.captureStream(30), { ...(type && { mimeType: type }), videoBitsPerSecond: 8_000_000 })
  const parts: Blob[] = []
  r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
  r.onstop = () => {
    const kind = r.mimeType || type || 'video/webm'
    // Without the codecs part, which the share menu does not know
    const plain = kind.split(';')[0]
    if (parts.length) void saveFile(new File(parts, `winter-fest-drone-${stamp()}.${plain.includes('mp4') ? 'mp4' : 'webm'}`, { type: plain }))
    else toast('Nothing was recorded.')
  }
  r.start(1000)
  rec = { r, parts, type, at: Date.now() }
  set({ droneRec: true })
}
export function stopRecording() {
  if (!rec) return
  if (rec.r.state !== 'inactive') rec.r.stop()
  rec = null
  set({ droneRec: false })
}
export const toggleRecording = () => (rec ? stopRecording() : startRecording())
