import { type AvatarLook, type Slot, packLook, worn } from '@winter-fest/shared'
import * as THREE from 'three'
import { OPEN, faceOf } from '../scene/face.ts'
import { jointed, setJoints } from '../scene/jointed.tsx'
import { bakedMat } from '../scene/prims.tsx'
import { JOINT, LIMBS, type Limb, alone, dressed } from '../scene/wardrobe.ts'

/** Small pictures of pieces and faces. One renderer draws them all, a few per frame, and the results are kept. */
const PX = 168
const KEEP = 400
const done = new Map<string, HTMLCanvasElement>()
let gl: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.OrthographicCamera; body: THREE.Group } | null = null
interface Job { key: string; make: () => void; to: Set<HTMLCanvasElement> }
const jobs = new Map<string, Job>()
let busy = false

function kit() {
  if (gl) return gl
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  r.setPixelRatio(1)
  r.setSize(PX, PX, false)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#eaf2ff', '#6a7068', 2.3))
  const key = new THREE.DirectionalLight('#fff0dd', 1.8)
  key.position.set(2.5, 4, 5)
  const body = new THREE.Group()
  scene.add(key, body)
  return (gl = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20), body })
}
const AT: Record<Limb, [number, number, number]> = {
  torso: [0, 0, 0], head: [0, JOINT.neck, 0], armL: [JOINT.shoulderX, JOINT.shoulder, 0], armR: [-JOINT.shoulderX, JOINT.shoulder, 0], legL: [JOINT.hipX, JOINT.hip, 0], legR: [-JOINT.hipX, JOINT.hip, 0],
}
/** Where the camera looks on a head: middle and half height. */
const VIEW: Partial<Record<Slot, [number, number]>> = { face: [1.49, 0.2], brows: [1.56, 0.11], eyes: [1.5, 0.12], lips: [1.425, 0.1], beard: [1.4, 0.17] }

/** The limbs one by one, or a whole figure as dressed() makes it. */
function shoot(geo: Record<Limb, THREE.BufferGeometry | null> | THREE.BufferGeometry, face: AvatarLook | null, view: [number, number] | null, yaw: number) {
  const { r, scene, cam, body } = kit()
  body.clear()
  const figure = geo instanceof THREE.BufferGeometry ? jointed(geo, { middle: [0, 1, 0], reach: 3 }) : null
  const skeleton = figure && setJoints(figure, LIMBS.map((l) => {
    const joint = new THREE.Object3D()
    joint.position.set(...AT[l])
    body.add(joint)
    return joint
  }))
  if (figure) body.add(figure)
  if (!(geo instanceof THREE.BufferGeometry)) for (const l of LIMBS) {
    const g = geo[l]
    if (!g) continue
    const m = new THREE.Mesh(g, bakedMat)
    m.position.set(...AT[l])
    body.add(m)
  }
  if (face) {
    const m = new THREE.Mesh(OPEN[face.head], faceOf(face))
    m.position.y = JOINT.neck
    body.add(m)
  }
  body.rotation.y = yaw
  body.updateMatrixWorld(true)
  let mid = new THREE.Vector3(0, view?.[0] ?? 1.5, 0)
  let half = view?.[1] ?? 0.3
  if (!view) {
    const box = figure ? around(figure) : new THREE.Box3().setFromObject(body, true)
    if (!box.isEmpty()) {
      mid = box.getCenter(new THREE.Vector3())
      const s = box.getSize(new THREE.Vector3())
      half = Math.max(s.x, s.y, 0.12) * 0.56
    }
  }
  Object.assign(cam, { left: -half, right: half, top: half, bottom: -half })
  cam.position.set(mid.x, mid.y, 8)
  cam.updateProjectionMatrix()
  r.render(scene, cam)
  skeleton?.dispose()
}
/** The box round a figure as it stands. */
function around({ geometry, skeleton }: THREE.SkinnedMesh) {
  const box = new THREE.Box3()
  const p = geometry.attributes.position
  const on = geometry.attributes.skinIndex
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(skeleton.bones[on.getX(i)].matrixWorld))
  return box
}

function pump() {
  if (!jobs.size) return void (busy = false)
  busy = true
  const until = performance.now() + 7
  for (const [key, job] of jobs) {
    jobs.delete(key)
    if (![...job.to].some((c) => c.isConnected)) continue
    job.make()
    const c = document.createElement('canvas')
    c.width = c.height = PX
    c.getContext('2d')!.drawImage(gl!.r.domElement, 0, 0)
    done.set(key, c)
    if (done.size > KEEP) done.delete(done.keys().next().value!)
    for (const to of job.to) paint(to, c)
    if (performance.now() > until) break
  }
  requestAnimationFrame(pump)
}
function paint(to: HTMLCanvasElement, from: HTMLCanvasElement) {
  to.width = to.height = PX
  to.getContext('2d')!.drawImage(from, 0, 0)
}
function ask(key: string, to: HTMLCanvasElement, make: () => void) {
  const c = done.get(key)
  if (c) return paint(to, c)
  for (const j of jobs.values()) j.to.delete(to)
  const job = jobs.get(key) ?? { key, make, to: new Set() }
  job.to.add(to)
  jobs.set(key, job)
  if (!busy) { busy = true; requestAnimationFrame(pump) }
}

const ON_HEAD: Slot[] = ['face', 'brows', 'eyes', 'lips', 'hair', 'beard', 'hat', 'glasses', 'ears']
/** One piece in its color, on a bare head where it needs one. */
/** `flat` leaves out the head that hats and glasses are shown on. */
export function drawPiece(to: HTMLCanvasElement, slot: Slot, id: string, look: AvatarLook, flat = false) {
  const head = !flat && ON_HEAD.includes(slot)
  const key = [slot, id, look.colors[slot], look.wide, look.head, ...(head ? [look.skin, look.eyes, look.brows, look.lips, look.colors.eyes, look.colors.lips, look.colors.hair] : [])].join()
  ask(key, to, () => {
    const geo = alone(slot, id, look, flat)
    // One hand, up close: a pair would be two specks far apart
    if (slot === 'hands') { geo.armR?.dispose(); geo.armR = null }
    shoot(geo, head ? { ...look, [slot]: id } : null, VIEW[slot] ?? null, slot === 'ears' ? 0.9 : slot === 'back' || slot === 'bag' ? Math.PI - 0.4 : slot === 'hands' ? 0.9 : VIEW[slot] ? 0 : 0.35)
    for (const g of Object.values(geo)) g?.dispose()
  })
}
/** Head and shoulders, for lists of people. */
export function drawFace(to: HTMLCanvasElement, look: AvatarLook) {
  ask(`who|${packLook(look)}`, to, () => {
    const d = dressed(look)
    const drop = d.hold()
    shoot(d.geo, worn(look), [1.46, 0.42], 0.3)
    drop()
  })
}
/** The whole figure, for the skins. */
export function drawFigure(to: HTMLCanvasElement, look: AvatarLook) {
  ask(`all|${packLook(look)}`, to, () => {
    const d = dressed(look)
    const drop = d.hold()
    shoot(d.geo, worn(look), null, 0.4)
    drop()
  })
}
