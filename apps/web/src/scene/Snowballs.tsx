import { useFrame } from '@react-three/fiber'
import { BLASTERS, groundAt, shieldsApi, solidAt } from '@winter-fest/shared'
import { useMemo } from 'react'
import * as THREE from 'three'
import { GEL_GRAVITY, foes, touches } from '../lib/actions.ts'
import { blip, burstAt } from '../lib/audio.ts'
import { scoped } from '../lib/actions.ts'
import { type Ball, type Ent, balls, ents, marks, me } from '../lib/runtime.ts'
import { send } from '../lib/net.ts'
import { get, notify, splat } from '../lib/store.ts'

const MAX = 320
let told = -1e9
const MAX_BLOBS = 140
const BLOB_MS = 7000
interface Puff { p: THREE.Vector3; v: THREE.Vector3; life: number; size: number; c: THREE.Color }
/** Gel that stuck to something. On a player, `p` and `n` are in the body's own space, so it moves along. */
interface Blob { on: Ent | null; p: THREE.Vector3; n: THREE.Vector3; born: number; size: number; c: THREE.Color }
const SNOW = new THREE.Color('#f4fbff')
const GEL = new Map(Object.entries(BLASTERS).map(([id, b]) => [id, b.colors.map((c) => new THREE.Color(c))]))
const gun = (b: Ball) => BLASTERS[b.gel!]!
const shade = (b: Ball) => Math.floor(b.born / gun(b).every) % gun(b).colors.length
const tint = (b: Ball) => (b.gel ? GEL.get(b.gel)![shade(b)] : SNOW)
/** How much bigger than usual. */
const size = (b: Ball) => (b.gel ? gun(b).size : 1)
const UP = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)

function instanced(geo: THREE.BufferGeometry, max: number) {
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), max)
  for (let i = 0; i < max; i++) m.setColorAt(i, SNOW)
  m.frustumCulled = false
  m.count = 0
  return m
}

/** Puts a hit on the nearest face of the boxy body. */
function onBody(e: Ent, hit: THREE.Vector3): Pick<Blob, 'p' | 'n'> {
  const p = hit.clone().sub(e.pos).applyAxisAngle(UP, -e.ry)
  const side = Math.abs(p.x) / 0.36 > Math.abs(p.z) / 0.24
  const n = side ? new THREE.Vector3(Math.sign(p.x) || 1, 0, 0) : new THREE.Vector3(0, 0, Math.sign(p.z) || 1)
  const head = p.y > 1.3
  const [w, d] = head ? [0.235, 0.225] : [0.26, 0.16]
  return { p: new THREE.Vector3(side ? n.x * w : THREE.MathUtils.clamp(p.x, -w + 0.06, w - 0.06), THREE.MathUtils.clamp(p.y, 0.3, 1.78), side ? THREE.MathUtils.clamp(p.z, -0.12, 0.12) : n.z * d), n }
}

/** Everything in the air: snowballs and gel, where they land, and what they leave behind. */
export function Snowballs() {
  const mesh = useMemo(() => instanced(new THREE.SphereGeometry(0.12, 8, 6), MAX), [])
  const stuck = useMemo(() => instanced(new THREE.SphereGeometry(0.12, 10, 6), MAX_BLOBS), [])
  const puffs = useMemo<Puff[]>(() => [], [])
  const blobs = useMemo<Blob[]>(() => [], [])
  const o = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const now = performance.now()
    const { blocked } = get()
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]
      // Short steps, so a fast ball cannot jump past a player between two frames
      const steps = Math.max(1, Math.ceil((b.v.length() * dt) / 0.25))
      const h = dt / steps
      let body: Ent | null = null
      let wall = now - b.born > 4000
      let gone = false
      for (let k = 0; k < steps && !body && !wall && !gone; k++) {
        b.v.y -= (b.gel ? GEL_GRAVITY : 14) * h
        b.p.addScaledVector(b.v, h)
        if (b.from !== me.id && touches(b.p, me.pos)) body = me
        for (const e of ents.values()) if (e.id !== b.from && !blocked.includes(e.id) && touches(b.p, e.pos)) body = e
        gone = !body && shieldsApi(b.p.x, b.p.y, b.p.z)
        wall = solidAt(b.p.x, b.p.y, b.p.z)
      }
      if (!body && !wall && !gone) continue
      balls.splice(i, 1)
      // No splat, no sound, no mark: Api just goes on scooping
      if (gone) continue
      const c = tint(b)
      const away = b.v.clone().normalize().negate()
      burstAt(b.p.x, b.p.y, b.p.z, b.gel ? 0.09 : 0.14, b.gel ? 700 : 800, body ? 0.9 : 0.5)
      puffs.push({ p: b.p.clone(), v: new THREE.Vector3(), life: 0.16, size: b.gel ? 16 * size(b) : 10, c })
      for (let k = 0; k < (b.gel ? Math.round(6 + 3 * size(b)) : 7); k++)
        puffs.push({ p: b.p.clone(), v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 - 0.1, Math.random() - 0.5).addScaledVector(away, 0.5).multiplyScalar(b.gel ? 4 : 5), life: 0.3 + Math.random() * 0.3, size: 1, c })
      if (b.gel) {
        const floor = groundAt(b.p.x, b.p.z, b.p.y + 0.3)
        const flat = !body && b.p.y - floor < 0.35
        const on = body ? onBody(body, b.p) : flat ? { p: b.p.clone().setY(floor + 0.02), n: UP } : { p: b.p.clone(), n: away }
        blobs.push({ on: body, ...on, born: now, size: (0.8 + Math.random() * 0.6) * size(b), c })
        if (blobs.length > MAX_BLOBS) blobs.shift()
      }
      if (!body) continue
      body.pose.hit = now
      if (body === me) {
        // A burst says it once
        if (!b.gel || now - told > 4000) notify(b.gel ? `Splat! ${b.by} got you with gel` : `${b.by} hit you with a snowball!`)
        blip('splat')
        if (b.gel) told = now
        if (b.gel) splat(gun(b).colors[shade(b)])
      } else if (b.mine) {
        marks.hit = now
        if (b.gel && foes(me.id, body.id)) send({ t: 'warHit', to: body.id })
        blip('mark')
      }
    }

    let n = 0
    const put = (p: THREE.Vector3, s: number, c: THREE.Color) => {
      if (n >= MAX) return
      mesh.setColorAt(n, c)
      o.position.copy(p)
      o.quaternion.identity()
      o.scale.setScalar(s)
      o.updateMatrix()
      mesh.setMatrixAt(n++, o.matrix)
    }
    const near = scoped()
    for (const b of balls) {
      // A ball just out of the muzzle would fill the scope
      if (near && b.mine && b.p.distanceToSquared(me.pos) < 36) continue
      put(b.p, b.gel ? 0.75 * size(b) : 1, tint(b))
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]
      p.life -= dt
      if (p.life <= 0) {
        puffs.splice(i, 1)
        continue
      }
      // The flash swells and is gone in a blink; the drops fall
      if (p.size > 1) put(p.p, (0.16 - p.life) * p.size, p.c)
      else {
        p.v.y -= 12 * dt
        p.p.addScaledVector(p.v, dt)
        put(p.p, p.life * 1.1, p.c)
      }
    }
    mesh.count = n
    if (n) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }

    let k = 0
    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i]
      const age = now - b.born
      if (age > BLOB_MS || (b.on && b.on !== me && !ents.has(b.on.id))) {
        blobs.splice(i, 1)
        continue
      }
      if (b.on && !b.on.obj?.visible) continue
      const s = b.size * Math.min(1, 0.5 + age / 90) * Math.min(1, (BLOB_MS - age) / 1500)
      o.position.copy(b.p)
      o.quaternion.setFromUnitVectors(Z, b.n)
      if (b.on) {
        o.position.applyAxisAngle(UP, b.on.ry).add(b.on.pos)
        o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, b.on.ry))
        // Gel slides down a little before it lets go
        o.position.y -= (age / BLOB_MS) * 0.12
      }
      o.scale.set(s, s * (b.on ? 1 + age / BLOB_MS : 1), s * 0.28)
      o.updateMatrix()
      stuck.setColorAt(k, b.c)
      stuck.setMatrixAt(k++, o.matrix)
    }
    stuck.count = k
    if (k) {
      stuck.instanceMatrix.needsUpdate = true
      stuck.instanceColor!.needsUpdate = true
    }
  })
  return <><primitive object={mesh} /><primitive object={stuck} /></>
}
