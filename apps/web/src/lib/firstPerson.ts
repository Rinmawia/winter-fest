import * as THREE from 'three'
import { aiming, inMatch } from './actions.ts'
import { drone } from './drone.ts'
import { filming } from './filming.ts'
import { cam, me } from './runtime.ts'
import { get } from './store.ts'
import { isWeapon } from '@winter-fest/shared'

/**
 * First person (FPV), picked from the eye at the top: the world through your avatar's own eyes. The body stays in the
 * picture, so you see your hands, your legs and whatever you hold, but not the head the eyes are in.
 */
/** Whether your own view is from the eyes right now. The phone camera, the photobooth, a flying drone and a match have their own; turned into something by a spell, you get to see it. */
export const inEyes = (s = get()) => s.fpv && s.phase === 'play' && !cam.photo && !cam.booth && !drone.on && !filming.on && !inMatch(s) && (!s.spelled[s.myId] || s.spelled[s.myId] === 'lift')
/** With a weapon up, the hands are drawn in front of the view as in a match, and the body steps aside. */
export const gunUp = (s = get()) => inEyes(s) && aiming() && !!s.hold && isWeapon(s.hold)

/** The parts of your own avatar this needs, set as they are drawn. */
export const own = {
  head: null as THREE.Object3D | null,
  /** The name, the bubble and the like over the head. */
  over: new Set<THREE.Object3D>(),
  /** What belongs in your own view only: the weapon in front of it. */
  only: new Set<THREE.Object3D>(),
}

/** Set while your own view is drawn, and not for the stage cam, a minimized drone or the shadows: those have your head. */
let headless = false
const HEAD = 1
const m = new THREE.Matrix4()
/** Puts the head of the one-piece figure where it belongs, or folds it into a single point. */
function fold(mesh: THREE.SkinnedMesh, away: boolean) {
  const { bones, boneMatrices, boneTexture } = mesh.skeleton
  if (!boneMatrices || !boneTexture) return
  m.copy(bones[HEAD].matrixWorld)
  // Inside the neck, where the point is out of sight
  if (away) { const p = m.elements; m.makeScale(0, 0, 0).setPosition(p[12], p[13], p[14]) }
  m.toArray(boneMatrices, HEAD * 16)
  boneTexture.needsUpdate = true
}
/** Your own figure. Gives back what undoes it. */
export function ownFigure(mesh: THREE.SkinnedMesh) {
  mesh.onBeforeRender = () => fold(mesh, headless)
  mesh.onBeforeShadow = () => { if (headless) fold(mesh, false) }
  return () => { mesh.onBeforeRender = mesh.onBeforeShadow = () => {} }
}
/** Draws your own view, from the eyes without the head round them. */
export function throughEyes(draw: () => void) {
  own.only.forEach((o) => { o.visible = true })
  if (inEyes()) {
    headless = true
    const hid = [own.head, ...own.over].filter((o): o is THREE.Object3D => !!o?.visible)
    for (const o of hid) o.visible = false
    draw()
    for (const o of hid) o.visible = true
    headless = false
  } else draw()
  own.only.forEach((o) => { o.visible = false })
}

/** Where the eyes are from the neck joint, before the avatar's size: in front of the face, so nothing of the collar is in the way. */
const EYES = { up: 0.2, ahead: 0.13 }
const at = new THREE.Vector3()
const back = new THREE.Matrix4()
/** The eyes in the space of the body, eased, so a walk or a dance rocks the view only a little. */
const local = new THREE.Vector3()
let fresh = true
const calm = matchMedia('(prefers-reduced-motion: reduce)')
/** Where the eyes are now, whatever the body does: standing, lying, on shoulders, swimming, on a ride. Null before the avatar is there. */
export function eyesAt(out: THREE.Vector3, size: number, dt: number) {
  const { obj } = me
  if (!obj || !own.head) { fresh = true; return null }
  // Both as they were drawn last, so a fast ride does not pull them apart
  at.setFromMatrixPosition(own.head.matrixWorld).applyMatrix4(back.copy(obj.matrixWorld).invert())
  at.y += EYES.up * size
  at.z += EYES.ahead * size
  if (fresh || at.distanceTo(local) > 3) local.copy(at)
  else local.lerp(at, 1 - Math.exp(-(calm.matches ? 4 : 9) * dt))
  fresh = false
  return out.copy(local).applyQuaternion(obj.quaternion).add(obj.position)
}
/** The next look through the eyes starts where they are, without gliding there. */
export const blink = () => { fresh = true }
/** While your own view is drawn: draws you once as everybody else sees you, for a mirror. */
export function asOthers(draw: () => void) {
  const was = headless
  const back = was ? [own.head].filter((o): o is THREE.Object3D => !!o && !o.visible) : []
  const only = [...own.only].filter((o) => o.visible)
  for (const o of back) o.visible = true
  for (const o of only) o.visible = false
  headless = false
  draw()
  headless = was
  for (const o of back) o.visible = false
  for (const o of only) o.visible = true
}
