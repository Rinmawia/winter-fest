import { useFrame, useThree } from '@react-three/fiber'
import { Anim, IN_TENT, LYING, BOOTH_CAM, BOOTH_SPOT, TENTS, WATER, ZIP, hill, inTent, onRiverside, sizeOf, solidAt, tallOf } from '@winter-fest/shared'
import { inBed, inside, rest } from '../lib/camp.ts'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { aiming, inMatch, scoped } from '../lib/actions.ts'
import { aimDrone } from './droneCam.ts'
import { drone } from '../lib/drone.ts'
import { isUnder } from '../lib/dive.ts'
import { blink, eyesAt, inEyes } from '../lib/firstPerson.ts'
import { filming } from '../lib/filming.ts'
import { seat } from '../lib/fun.ts'
import { boothView, cam, ents, me, quake, selfieHold } from '../lib/runtime.ts'
import { glideLook } from '../lib/input.ts'
import { get } from '../lib/store.ts'
import { kiteView, kites } from '../lib/kite.ts'
import { wild } from '../lib/wild.ts'
import { MIDDLE } from './body.ts'
import { pickAt, stage } from '../lib/track.ts'

const eye = new THREE.Vector3()
const dir = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const lean = new THREE.Quaternion()
const level = new THREE.Quaternion()
const at = new THREE.Vector3()
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Where the phone is held in a selfie, from the avatar's feet: along its nose, towards its right hand, and up. */
const HAND = { out: 1.75, side: 0.5, up: 1.82 }
const SELFIE_FOV = 98
/** A follower faces where their partner leads, so the selfie can only swing this far round them. On a seat it is WRIST. */
const FOLLOW_SWING = 0.6
/** The view through a lens this many times as long. */
const zoomed = (fov: number, focal: number) => (2 * Math.atan(Math.tan((fov * Math.PI) / 360) / focal) * 180) / Math.PI
/** From here on the phone is out of the hand's reach, so the arm comes down. */
const REACH = 1.08
/** How many times as far from the face the phone can go without ending up in a wall or the ground. */
function room(face: THREE.Vector3, eye: THREE.Vector3, want: number) {
  let ok = 1
  for (let k = 1.1; ok < want; k += 0.1) {
    const t = Math.min(k, want) + 0.1
    if (solidAt(face.x + (eye.x - face.x) * t, face.y + (eye.y - face.y) * t, face.z + (eye.z - face.z) * t)) break
    ok = Math.min(k, want)
  }
  return ok
}
/**
 * The camera of a kite selfie hangs `back` metres behind the kite, `under` it and to its `side`, so the kite is in the
 * upper corner of the picture and whoever holds the string is below. `lift` is how far it looks over them, in radians.
 */
const KITE_CAM = { wide: 54, tall: 62, back: 5, under: 1.35, side: 0.4, lift: 0.05 }
/** How much the photobooth window takes in, top to bottom. */
const BOOTH_FOV = 36
/** How far the phone can turn in the hand before the body turns with it. */
const WRIST = 0.25
/** Turns the lens a little towards the owner, so they stand beside the middle and the fest fills the rest. */
const TOE_IN = 0.03
const calm = matchMedia('(prefers-reduced-motion: reduce)')
/** How far out the camera stays from someone in a zip line elevator, clear of the tower. */
const LIFT_CAM = 7

/**
 * First person in a Gel Blaster match, and everywhere with FPV mode on. Otherwise third person orbit, pulled in by walls, and over the right shoulder while aiming, or
 * from the eye through the scope. Photo mode is
 * first person, or a selfie that swings around the hand holding the phone.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    stage.scene = scene
    drone.pick = (x, y) => {
      const r = gl.domElement.getBoundingClientRect()
      return pickAt(x - r.left, y - r.top, camera, scene, r.width, r.height)
    }
    return () => { drone.pick = null; stage.scene = null }
  }, [camera, scene, gl])
  const dist = useRef(cam.dist)
  /** How much lower the view is for somebody sitting, eased. */
  const low = useRef(0)
  const aim = useRef(0)
  const scope = useRef(0)
  const lens = useRef(1)
  /**
   * Zooming into a selfie does what a portrait photographer does: a longer lens, from further back. You get
   * as much bigger as the zoom says, the fest behind you far more, and the face loses its wide-angle bulge.
   * `at` is the face, which keeps its height in the picture and comes towards the middle as it gets bigger.
   */
  const stepBack = (at: THREE.Vector3, free: boolean) => {
    const back = free ? room(at, camera.position, Math.max(1, lens.current)) : 1
    cam.focal = lens.current * back
    camera.updateMatrixWorld()
    const seen = eye.copy(at).applyMatrix4(camera.matrixWorldInverse)
    const x = seen.x / -seen.z
    const y = seen.y / -seen.z
    if (cam.focal > 1) {
      camera.rotateY(Math.atan(x / lens.current / cam.focal) - Math.atan(x))
      camera.rotateX(Math.atan(y) - Math.atan(y / cam.focal))
    }
    camera.position.sub(at).multiplyScalar(back).add(at)
    const fov = zoomed(SELFIE_FOV, cam.focal)
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    return back
  }
  /** The ground shaking under your feet. */
  const shake = () => {
    // A Phung walking by: a short jolt that dies away, never for those who asked for less motion
    if (quake.k > 0.02 && !calm.matches) {
      const now = performance.now()
      camera.position.y += quake.k * 0.075 * Math.sin(now / 17)
      camera.rotateZ(quake.k * 0.006 * Math.sin(now / 23))
    }
    // A Phung landing or roaring: far bigger, from all sides, and slower to settle
    if (quake.long > 0.02 && !calm.matches) {
      const now = performance.now()
      const k = quake.long
      camera.position.y += k * (0.085 * Math.sin(now / 19) + 0.05 * Math.sin(now / 47))
      camera.translateX(k * 0.06 * Math.sin(now / 29))
      camera.rotateZ(k * 0.011 * Math.sin(now / 33))
      camera.rotateX(k * 0.006 * Math.sin(now / 21))
    }
  }
  // Before the players move, so bodies and camera use the same direction in a frame
  useFrame((_, dt) => glideLook(dt), -4)
  useFrame((_, dt) => {
    if (filming.on) return filming.camera?.(camera)
    // Keep a useful horizontal view on tall phones
    const tall = size.width < size.height
    const eyes = inEyes()
    if (!eyes) blink()
    // Your own eyes take in more than a camera behind you
    const base = eyes ? (tall ? 82 : 68) : tall ? 72 : 58
    const to = scoped() && !cam.photo ? 1 : 0
    scope.current += (to - scope.current) * (1 - Math.exp(-18 * dt))
    if (Math.abs(to - scope.current) < 0.004) scope.current = to
    if (cam.booth) {
      // The photobooth's own camera, on its stand in front of the platform. The window on screen
      // shows about four metres of height around the platform, wherever the window sits. Strip shots
      // only zoom: the camera stays put and keeps the same centre.
      const zoom = boothView.zoom
      const h = (boothView.h || size.height) / zoom
      const fov = (2 * Math.atan(Math.tan((BOOTH_FOV * Math.PI) / 360) * (size.height / h)) * 180) / Math.PI
      const dx = Math.round((-boothView.pan.x / 4) * size.height)
      const dy = Math.round(size.height / 2 - (boothView.cy || size.height / 2) - (boothView.pan.y / 4) * size.height)
      if (camera.fov !== fov || !camera.view?.enabled || camera.view.offsetX !== dx || camera.view.offsetY !== dy) {
        camera.fov = fov
        camera.setViewOffset(size.width, size.height, dx, dy, size.width, size.height)
        camera.updateProjectionMatrix()
      }
      camera.position.set(BOOTH_CAM.x, BOOTH_CAM.y, BOOTH_CAM.z)
      camera.lookAt(BOOTH_SPOT.x, 1.6, BOOTH_SPOT.z)
      return
    }
    if (camera.view?.enabled) camera.clearViewOffset()
    // Glides to the zoom that was picked
    lens.current = cam.photo ? lens.current + (cam.lens - lens.current) * (1 - Math.exp(-14 * dt)) : 1
    if (Math.abs(lens.current - cam.lens) < 0.002) lens.current = cam.lens
    if (!cam.photo || !cam.selfie) cam.focal = lens.current
    if (drone.on) return aimDrone(camera, tall)
    const fov = cam.photo ? zoomed(cam.selfie ? SELFIE_FOV : cam.kite ? (tall ? KITE_CAM.tall : KITE_CAM.wide) : base, cam.focal) : (Math.atan(Math.tan((base * Math.PI) / 360) / (1 + (cam.zoom - 1) * scope.current)) * 360) / Math.PI
    // From Sakawrhmuituai Tlang one sees down into the valleys
    const far = 400 + 800 * Math.ceil(wild(camera.position))
    if (camera.fov !== fov || camera.near !== 0.1 || camera.far !== far) {
      camera.fov = fov
      camera.near = 0.1
      camera.far = far
      camera.updateProjectionMatrix()
    }
    const { yaw, pitch } = cam
    const cp = Math.cos(pitch)
    dir.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp)
    // Khuavang is tiny, so its camera comes down with it
    const body = sizeOf(tallOf(get().players[me.id]?.look))
    const small = body < 0.6 ? body / 0.6 : 1
    // Under water the body lies flat, so what the camera looks at is lower
    const under = isUnder(me)
    eye.set(me.pos.x, me.pos.y + (under ? 0.95 : 1.65) * small, me.pos.z)
    // Down on the ground the view goes round the middle of the body, not round the feet
    const flat = me.pose.aboard || under ? 0 : me.flat ?? 0
    low.current += ((me.anim === Anim.sit ? 0.4 : 0) - low.current) * (1 - Math.exp(-6 * dt))
    eye.x -= Math.sin(me.ry) * MIDDLE * body * flat
    eye.z -= Math.cos(me.ry) * MIDDLE * body * flat
    eye.y -= (0.75 * flat + low.current * (1 - flat)) * small
    aim.current += ((aiming() && !cam.photo ? 1 : 0) - aim.current) * (1 - Math.exp(-12 * dt))
    if (cam.photo) {
      const kite = cam.kite && kites.get(me.id)
      if (kite) {
        // Closer in, it hangs further back instead, so the kite keeps its size in the picture and only you get bigger
        const back = KITE_CAM.back * Math.max(1, lens.current)
        const hang = (yaw: number, pitch: number) => {
          const flat = Math.cos(pitch)
          dir.set(Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat)
          eye.set(Math.sin(yaw) * Math.sin(pitch), -flat, Math.cos(yaw) * Math.sin(pitch))
          return camera.position.copy(kite.at).addScaledVector(dir, back).addScaledVector(eye, KITE_CAM.under)
            .add(at.set(-Math.cos(yaw) * KITE_CAM.side, 0, Math.sin(yaw) * KITE_CAM.side))
        }
        // Looking around counts from the way to whoever holds the string, so they stay in the picture as it sways
        let yaw = Math.atan2(kite.at.x - me.pos.x, kite.at.z - me.pos.z)
        let pitch = 0.5
        for (let i = 0; i < 4; i++) {
          const c = hang(yaw, pitch)
          yaw = Math.atan2(c.x - me.pos.x, c.z - me.pos.z)
          pitch = Math.atan2(c.y - me.pos.y - 1.2 * body, Math.hypot(c.x - me.pos.x, c.z - me.pos.z)) - KITE_CAM.lift / lens.current
        }
        if (kiteView.fresh) Object.assign(cam, { yaw, pitch })
        else { cam.yaw += angle(yaw - kiteView.yaw); cam.pitch += pitch - kiteView.pitch }
        Object.assign(kiteView, { yaw, pitch, fresh: false })
        hang(cam.yaw, cam.pitch)
        camera.position.y = Math.max(camera.position.y, hill(camera.position.x, camera.position.z) + 0.6)
        camera.lookAt(at.copy(camera.position).sub(dir))
        return
      }
      if (cam.selfie) {
        cam.pitch = Math.max(-0.5, Math.min(0.6, cam.pitch))
        const s = get()
        const link = s.links.find((l) => l.leader === s.myId || l.follower === s.myId)
        const partner = link && ents.get(link.leader === s.myId ? link.follower : link.leader)
        if (link?.kind === 'dance' && partner) {
          // Dancing face to face: the phone goes round the pair, so both are in their moves side by side
          selfieHold.reach = false
          const mx = (me.pos.x + partner.pos.x) / 2
          const mz = (me.pos.z + partner.pos.z) / 2
          const r = 2.5
          camera.position.set(mx - Math.sin(cam.yaw) * r, me.pos.y + 1.7 + cam.pitch * 0.8, mz - Math.cos(cam.yaw) * r)
          camera.lookAt(mx, me.pos.y + 1.3, mz)
          stepBack(at.set(mx, me.pos.y + 1.4, mz), true)
          return
        }
        if (LYING.has(me.anim)) {
          // On your back: the phone is held up over the faces, looking down. Dragging moves it a little to the sides, and along the body.
          // In a tent it stays under the roof, which leaves little room to the sides
          const far = IN_TENT.has(me.anim) ? 0.32 : 1
          selfieHold.reach = false
          let round = angle(cam.yaw + Math.PI - me.ry)
          if (Math.abs(round) > 0.5) { cam.yaw -= round - Math.sign(round) * 0.5; round = Math.sign(round) * 0.5 }
          const fx = Math.sin(me.ry)
          const fz = Math.cos(me.ry)
          const head = 1.3 * body
          at.set(me.pos.x - fx * head, me.pos.y + 0.3, me.pos.z - fz * head)
          if (partner) { at.x += (partner.pos.x - me.pos.x) / 2; at.z += (partner.pos.z - me.pos.z) / 2 }
          const side = Math.sin(round) * 1.7 * (far < 1 ? 0.12 : 1)
          const down = cam.pitch * 1.2 * far
          camera.position.set(at.x + fz * side + fx * down, at.y + 1.7 * far, at.z - fx * side + fz * down)
          // The top of the picture is where the heads point
          camera.up.set(-fx, 0, -fz)
          camera.lookAt(at)
          camera.up.set(0, 1, 0)
          stepBack(at, false)
          return
        }
        selfieHold.reach = true
        let off = angle(cam.yaw + Math.PI - me.ry)
        // Someone who follows or sits on a seat cannot turn on their own, so the phone swings round them instead
        if (seat.on || link?.follower === s.myId) {
          // On a seat less far to the one side, where the hand that poses would leave the picture
          const to = seat.on ? Math.max(-WRIST, Math.min(0.02, off)) : Math.max(-FOLLOW_SWING, Math.min(FOLLOW_SWING, off))
          cam.yaw -= off - to
          off = angle(cam.yaw + Math.PI - me.ry)
        } else if (Math.abs(off) > WRIST) me.ry += off - Math.sign(off) * WRIST
        const sin = Math.sin(me.ry)
        const cos = Math.cos(me.ry)
        // Sitting, the hand is lower and nearer: under a ride's roof, and in front of the body
        const sat = me.anim === Anim.seat || me.anim === Anim.sit || me.anim === Anim.paddle
        // Whoever is with you has to fit too: a carried friend is above and behind, a hand held is to the left
        const pose = me.pose.link
        Object.assign(selfieHold, HAND)
        if (sat) Object.assign(selfieHold, { out: HAND.out * 0.8, side: HAND.side * 0.4, up: HAND.up - 0.5 })
        else if (pose === 'carrier') Object.assign(selfieHold, { out: 2.3, side: 0.3, up: 2.45 })
        else if (pose === 'carried') Object.assign(selfieHold, { out: 1.95, side: 0.35, up: 1.35 })
        else if (pose === 'handL') Object.assign(selfieHold, { out: 2, side: 0.1 })
        if (small < 1 && !pose) Object.assign(selfieHold, { out: selfieHold.out * small, side: selfieHold.side * small, up: selfieHold.up * small * 0.8 })
        const { out, side, up } = selfieHold
        camera.position.set(me.pos.x + sin * out - cos * side, me.pos.y + up + cam.pitch * 0.4, me.pos.z + cos * out + sin * side)
        const yaw = cam.yaw - TOE_IN
        const pitch = cam.pitch + 0.14
        at.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(camera.position)
        camera.lookAt(at)
        // Both of you, if you are linked. On a ride the cabin is in the way, so there only the lens gets longer
        at.set(me.pos.x, me.pos.y + (sat ? 1 : 1.5 * body), me.pos.z)
        if (partner) { at.x = (at.x + partner.pos.x) / 2; at.z = (at.z + partner.pos.z) / 2 }
        if (stepBack(at, !sat && !seat.on) > REACH) selfieHold.reach = false
      } else {
        camera.position.copy(eye)
        camera.lookAt(eye.sub(dir))
      }
      return
    }
    // Gel Blaster War is played in first person: the camera is your eyes
    const s = get()
    if (inMatch(s)) {
      const out = s.war.out.includes(s.myId)
      if (!out) {
        camera.position.set(me.pos.x, me.pos.y + 1.62, me.pos.z)
        camera.lookAt(at.copy(camera.position).sub(dir))
        return
      }
      // Splatted: watch a teammate who is still up, from behind
      const team = s.war.teams.find((t) => t.includes(s.myId)) ?? []
      const mate = team.map((id) => ents.get(id)).find((e) => e && !s.war.out.includes(e.id))
      if (mate) {
        eye.set(mate.pos.x, mate.pos.y + 1.65, mate.pos.z)
        camera.position.copy(eye).addScaledVector(dir, 3.4)
        camera.position.y = Math.max(0.25, camera.position.y)
        camera.lookAt(at.copy(camera.position).sub(dir))
        return
      }
    }
    if (eyes && eyesAt(eye, body, dt)) {
      camera.position.copy(eye)
      if (under) camera.position.y = Math.min(WATER - 0.12, camera.position.y)
      else if (onRiverside(eye.x, eye.z, 40)) camera.position.y = Math.max(WATER + 0.18, camera.position.y)
      camera.position.y = Math.max(hill(eye.x, eye.z) + 0.2, camera.position.y)
      camera.lookAt(at.copy(camera.position).sub(dir))
      // The coaster's slopes and banks tilt your head too
      if (me.tilt && me.obj && !flat && !calm.matches) camera.quaternion.premultiply(lean.copy(me.obj.quaternion).multiply(level.setFromAxisAngle(UP, -me.ry)))
      shake()
      return
    }
    // In a zip line tower's elevator the walls would pull the camera into the lattice: it stays out
    // past the tower instead, still turning round with the drag, and watches the cab go up or down
    if (seat.on?.kind === 'zip' && [ZIP, ...ZIP.lines].some((t) => Math.hypot(me.pos.x - t.x, me.pos.z - t.z) < ZIP.half)) {
      dist.current = Math.max(cam.dist, LIFT_CAM)
      camera.position.copy(eye).addScaledVector(dir, dist.current)
      camera.lookAt(at.copy(camera.position).sub(dir))
      return
    }
    // In a tent, looking around from just inside its door
    if (rest.within && inBed()) {
      const c = s.camps.find(inside)
      if (c) {
        const { h, l } = TENTS[c.size]
        const p = inTent(c, 0, l - 0.32)
        camera.position.set(p.x, hill(c.x, c.z) + h * 0.8, p.z)
        camera.lookAt(at.copy(camera.position).sub(dir))
        return
      }
    }
    // Over the shoulder, so the avatar does not stand on the crosshair
    eye.x += Math.cos(cam.yaw) * 0.72 * aim.current
    eye.z -= Math.sin(cam.yaw) * 0.72 * aim.current
    eye.y += 0.12 * aim.current
    const want = cam.dist + (Math.min(cam.dist, 3.1) - cam.dist) * aim.current
    let free = want
    // On a gym bar or a carousel horse the eye is inside that thing's own solid: it does not count,
    // so the camera only stops at a wall it meets after clear air, instead of sitting in your head
    let clear = !solidAt(eye.x, eye.y, eye.z)
    for (let d = 0.6; d <= want; d += 0.35) {
      const hit = solidAt(eye.x + dir.x * d, eye.y + dir.y * d, eye.z + dir.z * d)
      if (hit && clear) {
        // Close in on the exact spot, or the camera would hop from step to step as it swings along a wall or the ground
        let a = d - 0.35
        let b = d
        for (let i = 0; i < 6; i++) {
          const m = (a + b) / 2
          if (solidAt(eye.x + dir.x * m, eye.y + dir.y * m, eye.z + dir.z * m)) b = m
          else a = m
        }
        free = Math.max(0.6, b - 0.4)
        break
      }
      if (!hit) clear = true
    }
    // Quickly in, slowly out
    dist.current = free < dist.current ? free + (dist.current - free) * Math.exp(-(aim.current > 0.01 ? 14 : 22) * dt) : dist.current + (free - dist.current) * (1 - Math.exp(-6 * dt))
    camera.position.copy(eye).addScaledVector(dir, dist.current)
    // Through the scope the view is from the avatar's own eye
    camera.position.lerp(at.set(me.pos.x, me.pos.y + 1.65, me.pos.z), scope.current)
    // Above the snow, or above the water down at the river, or below its surface with whoever dives
    if (under) camera.position.y = Math.min(WATER - 0.22, Math.max(hill(camera.position.x, camera.position.z) + 0.25, camera.position.y))
    else camera.position.y = Math.max(onRiverside(camera.position.x, camera.position.z, 40) ? WATER + 0.25 : 0.25, camera.position.y)
    camera.lookAt(at.copy(camera.position).sub(dir))
    shake()
  }, -2)
  return null
}
