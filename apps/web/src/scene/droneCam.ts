import * as THREE from 'three'
import { FILM, asDrone, drone } from '../lib/drone.ts'
import { farSight } from '../lib/farSight.ts'
import { ownDrone } from '../lib/flyers.ts'
import { portrait } from '../lib/portrait.ts'
import { ents, me } from '../lib/runtime.ts'
import { where } from '../lib/track.ts'
import { wild } from '../lib/wild.ts'
import { look } from './Areas.tsx'
import { FAR_LAYER } from './Cull.tsx'
import { feed } from './feed.ts'

const dir = new THREE.Vector3()
const at = new THREE.Vector3()

/** Puts a camera where the drone's is. `tall` is for an upright picture. */
export function aimDrone(camera: THREE.PerspectiveCamera, tall: boolean) {
  const fov = (2 * Math.atan(Math.tan(((tall ? FILM.fovTall : FILM.fov) * Math.PI) / 360) / drone.lens) * 180) / Math.PI
  const far = farSight() ? 1200 : 400 + 800 * Math.ceil(wild(drone.eye))
  if (camera.fov !== fov || camera.near !== 0.1 || camera.far !== far) {
    camera.fov = fov
    camera.near = 0.1
    camera.far = far
    camera.updateProjectionMatrix()
  }
  // The drone is the camera: it looks the way the drag points, from wherever it has flown
  const cp = Math.cos(drone.pitch)
  dir.set(Math.sin(drone.yaw) * cp, Math.sin(drone.pitch), Math.cos(drone.yaw) * cp)
  camera.position.copy(drone.eye)
  camera.lookAt(at.copy(drone.eye).sub(dir))
  camera.rotateZ(-drone.roll - drone.bank)
  const m = drone.mark
  m.on = !!drone.target && where(drone.target, at)
  if (!m.on) return
  camera.updateMatrixWorld()
  at.project(camera)
  m.x = (at.x + 1) / 2
  m.y = (1 - at.y) / 2
  m.on = at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1
}

/** The camera of a minimized drone. Your own view keeps the usual one. */
const camera = new THREE.PerspectiveCamera()
/** Further than this from you, what Low leaves out around you is put back (metres). */
const APART = 25

/** Draws what a minimized drone sees, with you in it and without the drone itself, and then leaves everything as your own view had it. */
export function droneView(scene: THREE.Scene, width: number, height: number, draw: (camera: THREE.PerspectiveCamera) => void) {
  if (camera.aspect !== width / height) {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const { spot } = portrait
  const seen: [THREE.Object3D, boolean][] = []
  const near = (p: THREE.Vector3) => Math.hypot(drone.eye.x - p.x, drone.eye.y - p.y - 1.2, drone.eye.z - p.z)
  if (me.obj) {
    seen.push([me.obj, me.obj.visible])
    me.obj.visible = feed.meShown && near(me.pos) > 0.9
  }
  for (const e of ents.values()) {
    if (!e.obj?.visible || near(e.pos) > 1.7) continue
    seen.push([e.obj, true])
    e.obj.visible = false
  }
  ownDrone.show(false)
  asDrone(() => {
    aimDrone(camera, width < height)
    if (drone.eye.distanceTo(me.pos) > APART) camera.layers.enable(FAR_LAYER)
    else camera.layers.disable(FAR_LAYER)
    look(scene, camera.position)
    draw(camera)
  })
  ownDrone.show(true)
  for (const [o, on] of seen) o.visible = on
  portrait.spot = spot
}
