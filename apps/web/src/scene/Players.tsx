import { useFrame } from '@react-three/fiber'
import { Anim, PLAYER_R, RIDES, STEP, TEAMS, collide, groundAt, teamOf } from '@winter-fest/shared'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { aiming, fire, follow, letGo } from '../lib/actions.ts'
import { blip, updateListener } from '../lib/audio.ts'
import { GFX } from '../lib/gfx.ts'
import { sendMove } from '../lib/net.ts'
import { type Ent, cam, detail, emote, ents, glide, input, me, ride } from '../lib/runtime.ts'
import { get, set, uiBusy, useStore } from '../lib/store.ts'
import { Avatar } from './Avatar.tsx'
import { Crowd } from './Crowd.tsx'
import { shotOf } from './feed.ts'
import { FONT, makeCanvas, shadowTex, wrap } from './prims.tsx'

let vy = 0
let grounded = true
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

function stepMe(dt: number) {
  const s = get()
  // Splatted in a match: stuck until you are back in
  const busy = uiBusy() || performance.now() < s.outUntil
  let x = 0
  let z = 0
  if (!busy) {
    const k = input.keys
    x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + input.stick.x
    z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) + input.stick.y
  }
  const jump = !busy && (input.jump || input.keys.has('Space'))
  input.jump = false

  if (s.links.some((l) => l.follower === me.id)) {
    if (jump) letGo()
    vy = 0
    emote.until = 0
    return
  }

  let mag = Math.min(1, Math.hypot(x, z))
  const run = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || Math.hypot(input.stick.x, input.stick.y) > 0.96
  let speed = (run ? 8.5 : 5.5) * mag
  let dir = 0
  if (mag > 0.08) {
    // Screen-relative input to world heading
    const sin = Math.sin(cam.yaw)
    const cos = Math.cos(cam.yaw)
    dir = Math.atan2(x * cos + z * sin, -x * sin + z * cos)
    emote.until = 0
    if (s.following) follow(null)
  } else if (s.following) {
    const t = ents.get(s.following)
    const dx = t ? t.pos.x - me.pos.x : 0
    const dz = t ? t.pos.z - me.pos.z : 0
    const d = Math.hypot(dx, dz)
    if (!t || d > 45) follow(null)
    else if (d > 2) {
      mag = 1
      speed = Math.min(8.5, 3 + (d - 2) * 3)
      dir = Math.atan2(dx, dz)
      emote.until = 0
    }
  }
  const moving = mag > 0.08
  // Facing is spoken for while aiming or framing a selfie, so walking turns into sidestepping
  const aim = aiming()
  const strafe = aim || (cam.photo && cam.selfie)
  if (aim) me.ry += angleTo(me.ry, cam.yaw + Math.PI) * (1 - Math.exp(-22 * dt))
  me.pose.aim = aim ? -cam.pitch : 0
  const top = ride.on && s.hold ? RIDES[s.hold] : undefined
  if (top) {
    // Wheels roll: they take a moment to get going, carve round corners and coast to a stop
    const to = moving ? top * mag : 0
    ride.v += (to - ride.v) * (1 - Math.exp(-(to > ride.v ? 1.9 : 1.5) * dt))
    if (moving) me.ry += angleTo(me.ry, dir) * (1 - Math.exp(-5.5 * dt))
    me.pos.x += Math.sin(me.ry) * ride.v * dt
    me.pos.z += Math.cos(me.ry) * ride.v * dt
  } else if (moving) {
    me.pos.x += Math.sin(dir) * speed * dt
    me.pos.z += Math.cos(dir) * speed * dt
    if (!strafe) me.ry += angleTo(me.ry, dir) * (1 - Math.exp(-14 * dt))
  }
  if (jump && grounded) {
    vy = 7.6
    grounded = false
    emote.until = 0
    blip('jump')
  }
  const wantX = me.pos.x
  const wantZ = me.pos.z
  collide(me.pos, PLAYER_R)
  // Running into something kills the speed
  if (top) ride.v = Math.max(0, ride.v - Math.hypot(me.pos.x - wantX, me.pos.z - wantZ) / Math.max(dt, 0.001))
  vy -= 22 * dt
  me.pos.y += vy * dt
  const floor = groundAt(me.pos.x, me.pos.z, me.pos.y)
  // Staying glued to the ramp on the way down
  if (me.pos.y <= floor || (grounded && vy <= 0 && me.pos.y - floor < STEP)) {
    me.pos.y = floor
    vy = 0
    grounded = true
  } else grounded = false
  me.anim = top ? Anim.ride : !grounded ? Anim.jump : performance.now() < emote.until ? emote.code : moving ? Anim.walk : Anim.idle
}

/** One loop moves everybody: me, then remote players, then whoever is being carried or led. */
function Simulation() {
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const pickAt = useRef(0)
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05)
    const { links, players, myId, blocked } = get()
    stepMe(dt)
    if (performance.now() > pickAt.current) {
      pickAt.current = performance.now() + 250
      pickNear(camera)
    }
    if (input.fire && aiming()) fire(camera)
    const now = performance.now()
    for (const e of ents.values()) {
      glide(e, now)
      e.pose.link = null
    }
    me.pose.link = null
    const byId = (id: string): Ent | undefined => (id === myId ? me : ents.get(id))
    for (const l of links) {
      const a = byId(l.leader)
      const b = byId(l.follower)
      if (!a || !b) continue
      const sin = Math.sin(a.ry)
      const cos = Math.cos(a.ry)
      if (l.kind === 'carry') {
        b.pos.set(a.pos.x - sin * 0.36, a.pos.y + 0.55, a.pos.z - cos * 0.36)
        a.pose.link = 'carrier'
        b.pose.link = 'carried'
        b.anim = Anim.idle
      } else {
        b.pos.set(a.pos.x + cos * 0.95, a.pos.y, a.pos.z - sin * 0.95)
        a.pose.link = 'handL'
        b.pose.link = 'handR'
        b.anim = a.anim
      }
      b.ry = a.ry
    }
    for (const e of [me, ...ents.values()]) {
      e.pose.anim = e.anim
      e.pose.hold = players[e.id]?.hold ?? null
      e.pose.phone = players[e.id]?.phone ?? 0
      if (e === me) e.pose.hidePhone = cam.photo && cam.selfie
      if (!e.obj) continue
      e.obj.position.copy(e.pos)
      e.obj.rotation.y = e.ry
      // Anyone pressed up against the lens is hidden, so a crowd never blocks the view
      const lens = Math.hypot(camera.position.x - e.pos.x, camera.position.y - e.pos.y - 1.2, camera.position.z - e.pos.z)
      e.obj.visible = e === me ? !(cam.photo && !cam.selfie) && lens > 0.9 : !blocked.includes(e.id) && lens > 1.7
    }
    if (myId) sendMove(performance.now())
    fwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw))
    updateListener(me.pos, fwd)
  }, -3)
  return null
}

function Label({ text, y, bubble, bg }: { text: string; y: number; bubble?: boolean; bg?: string }) {
  const { tex, w, h } = useMemo(() => {
    const probe = makeCanvas(1, 1).g
    const size = 34
    probe.font = `700 ${size}px ${FONT}`
    const lines = bubble ? wrap(probe, text, 420).slice(0, 5) : [text]
    const w = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width))) + 44
    const h = lines.length * 42 + 22
    const { g, tex } = makeCanvas(w, h)
    g.fillStyle = bubble ? '#f6f5f5' : bg ?? 'rgba(12,33,28,.62)'
    g.beginPath()
    g.roundRect(1, 1, w - 2, h - 2, 18)
    g.fill()
    g.font = `700 ${size}px ${FONT}`
    g.fillStyle = bubble || bg ? '#0c211c' : '#ffffff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach((l, i) => g.fillText(l, w / 2, 32 + i * 42, w - 20))
    return { tex, w, h }
  }, [text, bubble, bg])
  useEffect(() => () => tex.dispose(), [tex])
  const k = 0.0072
  return (
    <sprite position={[0, y + (bubble ? (h * k) / 2 : 0), 0]} scale={[w * k, h * k, 1]} renderOrder={5} raycast={() => null}>
      <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

const PlayerView = memo(function PlayerView({ id }: { id: string }) {
  const info = useStore((s) => s.players[id])
  const bubble = useStore((s) => s.bubbles[id])
  const mine = useStore((s) => s.myId === id)
  const team = useStore((s) => teamOf(s.war, id))
  const ref = useRef<THREE.Group>(null)
  const ent = mine ? me : ents.get(id)
  useEffect(() => {
    if (!ent) return
    ent.obj = ref.current
    return () => { ent.obj = null }
  }, [ent])
  useEffect(() => {
    if (!bubble) return
    const t = setTimeout(() => set((s) => {
      const { [id]: b, ...rest } = s.bubbles
      return b === bubble ? { bubbles: rest } : {}
    }), bubble.until - Date.now())
    return () => clearTimeout(t)
  }, [bubble, id])
  if (!info || !ent) return null
  return (
    <group ref={ref}>
      <Avatar look={info.look} pose={ent.pose} hold={info.hold} phone={info.phone} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} scale={1.3} raycast={() => null}>
        <planeGeometry />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </mesh>
      {!mine && (
        <mesh
          position-y={1}
          visible={false}
          onClick={(e) => {
            if (e.delta > 8 || uiBusy() || cam.photo || aiming()) return
            e.stopPropagation()
            set({ modal: { k: 'player', id } })
          }}
        >
          <boxGeometry args={[1.1, 2.2, 1.1]} />
        </mesh>
      )}
      {!mine && <Label text={info.name} y={2.12} bg={team >= 0 ? TEAMS[team].color : undefined} />}
      {team >= 0 && <mesh rotation-x={-Math.PI / 2} position-y={0.04} raycast={() => null}><ringGeometry args={[0.46, 0.6, 28]} /><meshBasicMaterial color={TEAMS[team].color} transparent opacity={0.9} depthWrite={false} /></mesh>}
      {bubble && <Label text={bubble.text} y={2.45} bubble />}
    </group>
  )
})

const FULL_M = 45
/**
 * Picks who gets a full avatar, a name and speech bubbles: the nearest people, with those in view
 * first. Building one takes a moment, so only a few join at a time and nobody swaps in and out.
 */
function pickNear(camera: THREE.Camera) {
  const s = get()
  const was = new Set(s.near)
  camera.getWorldDirection(view)
  const must = new Set([s.following, s.modal?.k === 'player' ? s.modal.id : null, shotOf(), ...s.links.flatMap((l) => (l.leader === s.myId || l.follower === s.myId ? [l.leader, l.follower] : []))])
  const list: [string, number][] = []
  for (const e of ents.values()) {
    if (!s.players[e.id] || s.blocked.includes(e.id)) continue
    const dx = e.pos.x - camera.position.x
    const dz = e.pos.z - camera.position.z
    const d = Math.hypot(dx, dz)
    if (must.has(e.id)) list.push([e.id, -1])
    // Through the scope, far people fill the screen
    else if (d < FULL_M || (s.scope && d < FULL_M * 2)) list.push([e.id, d * (dx * view.x + dz * view.z < d * (s.scope ? 0.9 : 0.3) && d > 4 ? (s.scope ? 5 : 2) : 1) * (was.has(e.id) ? 0.8 : 1)])
  }
  list.sort((a, b) => a[1] - b[1])
  let fresh = 4
  const near = list.slice(0, Math.round(GFX[s.quality].avatars * detail.share)).map(([id]) => id).filter((id) => was.has(id) || fresh-- > 0)
  if (near.length !== s.near.length || near.some((id) => !was.has(id))) set({ near })
}
const view = new THREE.Vector3()

export function Players() {
  const near = useStore((s) => s.near)
  const myId = useStore((s) => s.myId)
  return (
    <>
      <Simulation />
      <Crowd />
      {myId && <PlayerView key={myId} id={myId} />}
      {near.map((id) => <PlayerView key={id} id={id} />)}
    </>
  )
}
