import * as THREE from 'three'
import { capture, cam, me } from './runtime.ts'
import { set, toast } from './store.ts'

/**
 * The admin's free-roam drone: a camera that flies anywhere over the fest while the avatar waits where
 * it was. Nobody else sees it, and nothing is sent to the server. Snapshots save a still of the view;
 * recording saves the canvas as a video.
 */
export const drone = { on: false, pos: new THREE.Vector3(), fast: false }
/** How far it may go: well past the fest, the park and the carnival, and up to a bird's-eye view. */
export const DRONE = { slow: 7, fast: 22, up: 6, top: 140, floor: 0.6, reach: 260 }

let saved = { yaw: 0, pitch: 0, dist: 0 }
export function startDrone() {
  saved = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }
  // Starts a little behind and above the avatar, looking the same way
  drone.pos.set(me.pos.x + Math.sin(cam.yaw) * 4, me.pos.y + 6, me.pos.z + Math.cos(cam.yaw) * 4)
  cam.pitch = 0.25
  drone.on = true
  set({ drone: true, modal: null, phone: null, bag: false, emotes: false })
}
export function stopDrone() {
  if (rec) stopRecording()
  drone.on = false
  Object.assign(cam, saved)
  set({ drone: false })
}

/** One frame of flight: x and z are screen-relative like walking, y is up and down. */
export function flyDrone(x: number, z: number, y: number, dt: number, boost = false) {
  const quick = drone.fast || boost
  const speed = quick ? DRONE.fast : DRONE.slow
  const sin = Math.sin(cam.yaw)
  const cos = Math.cos(cam.yaw)
  // Forward is where the camera looks, along the ground; same turn as walking
  const p = drone.pos
  p.x += (x * cos + z * sin) * speed * dt
  p.z += (-x * sin + z * cos) * speed * dt
  p.y += y * DRONE.up * (quick ? 2 : 1) * dt
  p.x = THREE.MathUtils.clamp(p.x, -DRONE.reach, DRONE.reach)
  p.z = THREE.MathUtils.clamp(p.z, -DRONE.reach, DRONE.reach)
  p.y = THREE.MathUtils.clamp(p.y, DRONE.floor, DRONE.top)
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.rel = 'noopener'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

/** A still of the whole view, without any buttons, at photo size. */
export async function droneSnapshot() {
  const canvas = document.querySelector('canvas')
  if (!capture.take || !canvas) return toast('The view is not ready yet.')
  const shot = capture.take(canvas.getBoundingClientRect())
  const blob = await new Promise<Blob | null>((r) => shot.toBlob(r, 'image/jpeg', 0.93))
  if (!blob) return toast('That snapshot did not work. Try again.')
  download(blob, `winter-fest-drone-${stamp()}.jpg`)
  toast('Snapshot saved')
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
    if (parts.length) download(new Blob(parts, { type: kind }), `winter-fest-drone-${stamp()}.${kind.includes('mp4') ? 'mp4' : 'webm'}`)
    toast(parts.length ? 'Video saved' : 'Nothing was recorded.')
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
