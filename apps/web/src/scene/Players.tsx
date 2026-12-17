import { useFrame } from '@react-three/fiber'
import { Anim, PLAYER_R, STEP, collide, groundAt } from '@winter-fest/shared'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { follow, letGo } from '../lib/actions.ts'
import { blip, updateListener } from '../lib/audio.ts'
import { sendMove } from '../lib/net.ts'
import { type Ent, cam, emote, ents, input, me } from '../lib/runtime.ts'
import { get, set, uiBusy, useStore } from '../lib/store.ts'
import { Avatar } from './Avatar.tsx'
import { FONT, makeCanvas, wrap } from './prims.tsx'

let vy = 0
let grounded = true
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

function stepMe(dt: number) {
  const s = get()
  const busy = uiBusy()
  let x = 0
  let z = 0
  if (!busy) {
    const k = input.keys
    x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + input.stick.x
    z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) + input.stick.y
    if (input.look.x || input.look.y) {
      cam.yaw -= input.look.x * 2.6 * dt
      cam.pitch = Math.max(-1.1, Math.min(1.25, cam.pitch + input.look.y * 1.7 * dt))
    }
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
  if (moving) {
    me.pos.x += Math.sin(dir) * speed * dt
    me.pos.z += Math.cos(dir) * speed * dt
    me.ry += angleTo(me.ry, dir) * (1 - Math.exp(-14 * dt))
  }
  if (jump && grounded) {
    vy = 7.6
    grounded = false
    emote.until = 0
    blip('jump')
  }
  collide(me.pos, PLAYER_R)
  vy -= 22 * dt
  me.pos.y += vy * dt
  const floor = groundAt(me.pos.x, me.pos.z, me.pos.y)
  // Staying glued to the ramp on the way down
  if (me.pos.y <= floor || (grounded && vy <= 0 && me.pos.y - floor < STEP)) {
    me.pos.y = floor
    vy = 0
    grounded = true
  } else grounded = false
  me.anim = !grounded ? Anim.jump : performance.now() < emote.until ? emote.code : moving ? Anim.walk : Anim.idle
}

/** One loop moves everybody: me, then remote players, then whoever is being carried or led. */
function Simulation() {
  const fwd = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05)
    const { links, players, myId, blocked } = get()
    stepMe(dt)
    const k = 1 - Math.exp(-11 * dt)
    for (const e of ents.values()) {
      const [x, y, z, r, a] = e.to
      // Too far to glide: they respawned or were set down somewhere else
      if (Math.hypot(x - e.pos.x, z - e.pos.z) > 9) e.pos.set(x, y, z)
      e.pos.x += (x - e.pos.x) * k
      e.pos.y += (y - e.pos.y) * k
      e.pos.z += (z - e.pos.z) * k
      e.ry += angleTo(e.ry, r) * k
      e.anim = a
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

const shadowTex = (() => {
  const { g, tex } = makeCanvas(64, 64)
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 31)
  r.addColorStop(0, 'rgba(0,0,0,.6)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return tex
})()

function Label({ text, y, bubble }: { text: string; y: number; bubble?: boolean }) {
  const { tex, w, h } = useMemo(() => {
    const probe = makeCanvas(1, 1).g
    const size = 34
    probe.font = `700 ${size}px ${FONT}`
    const lines = bubble ? wrap(probe, text, 420).slice(0, 5) : [text]
    const w = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width))) + 44
    const h = lines.length * 42 + 22
    const { g, tex } = makeCanvas(w, h)
    g.fillStyle = bubble ? '#eef4f7' : 'rgba(8,16,26,.62)'
    g.beginPath()
    g.roundRect(1, 1, w - 2, h - 2, 18)
    g.fill()
    g.font = `700 ${size}px ${FONT}`
    g.fillStyle = bubble ? '#0f1d2b' : '#ffffff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach((l, i) => g.fillText(l, w / 2, 32 + i * 42, w - 20))
    return { tex, w, h }
  }, [text, bubble])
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
      <Avatar look={info.look} pose={ent.pose} hold={info.hold} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} scale={1.3} raycast={() => null}>
        <planeGeometry />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </mesh>
      {!mine && (
        <mesh
          position-y={1}
          visible={false}
          onClick={(e) => {
            if (e.delta > 8 || uiBusy() || cam.photo) return
            e.stopPropagation()
            set({ modal: { k: 'player', id } })
          }}
        >
          <boxGeometry args={[1.1, 2.2, 1.1]} />
        </mesh>
      )}
      {!mine && <Label text={info.name} y={2.2} />}
      {bubble && <Label text={bubble.text} y={2.45} bubble />}
    </group>
  )
})

export function Players() {
  const ids = useStore((s) => Object.keys(s.players).join())
  return (
    <>
      <Simulation />
      {ids && ids.split(',').map((id) => <PlayerView key={id} id={id} />)}
    </>
  )
}
