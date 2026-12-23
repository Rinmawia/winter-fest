import { Anim, SPELL, type ServerMsg, type SpellId, hill, seatOf, teamOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { hopOff, inMatch } from './actions.ts'
import { blip } from './audio.ts'
import { seat } from './fun.ts'
import { send } from './net.ts'
import { type Ent, cam, emote, ents, me } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** Lalruanga's flying and spells. The server decides whether a spell lands, see `cast` there. */
type State = ReturnType<typeof get>
export const isMagician = (s: State = get()) => s.players[s.myId]?.look.legend === 'lalruanga'
/** Turned into something at the moment, yourself. */
export const mySpell = (s: State = get()): SpellId | undefined => s.spelled[s.myId]

/** Up in the air is fine alone, or with a friend by the hand or on the shoulders, but not in a match, on a ride or being led. */
export const canFly = (s: State = get()) =>
  isMagician(s) && !inMatch(s) && !seatOf(s.war, s.myId) && !seat.on && !s.pod?.members.includes(s.myId) && !mySpell(s) && performance.now() >= s.outUntil && !s.links.some((l) => l.follower === s.myId || (l.kind === 'dance' && l.leader === s.myId))
export function toggleFly() {
  const s = get()
  if (s.fly) return set({ fly: false })
  if (!canFly(s)) return toast('You can\'t fly from here.')
  hopOff()
  emote.until = 0
  set({ fly: true })
  castFx.push({ kind: 'lift', id: s.myId })
  blip('swoosh')
  toast(s.touch ? 'You are flying. Hold jump to rise, tap Fly to land.' : 'You are flying. Hold Space to rise, press Y to land.')
}

/** Who a spell would hit: the nearest player in reach, with those in front of the camera first. */
export function spellTarget(): Ent | null {
  const s = get()
  let best: Ent | null = null
  let score = Infinity
  for (const e of ents.values()) {
    if (!s.players[e.id] || s.blocked.includes(e.id) || s.spelled[e.id] || teamOf(s.war, e.id) >= 0) continue
    const dx = e.pos.x - me.pos.x
    const dz = e.pos.z - me.pos.z
    const d = Math.hypot(dx, dz)
    if (d > SPELL.reach) continue
    const ahead = -Math.sin(cam.yaw) * dx - Math.cos(cam.yaw) * dz
    const k = d * (ahead > d * 0.5 ? 1 : ahead > 0 ? 2 : 4)
    if (k < score) { score = k; best = e }
  }
  return best
}
export const spellWait = (now = performance.now()) => Math.max(0, get().spellAt - now)
export function castSpell(as: SpellId) {
  const s = get()
  if (!isMagician(s) || inMatch(s) || mySpell(s)) return
  if (spellWait() > 0) return toast(`Your magic is back in ${Math.ceil(spellWait() / 1000)} s.`)
  if (as === 'bloom') {
    const x = me.pos.x - Math.sin(cam.yaw) * 3.5
    const z = me.pos.z - Math.cos(cam.yaw) * 3.5
    send({ t: 'spell', as, p: [x, me.pos.y - (s.fly ? me.pos.y - hill(x) : 0), z] })
  } else {
    const e = spellTarget()
    if (!e) return toast('Nobody is close enough. Step nearer to someone.')
    send({ t: 'spell', as, to: e.id })
    me.ry = Math.atan2(e.pos.x - me.pos.x, e.pos.z - me.pos.z)
  }
  emote.code = Anim.cast
  emote.until = performance.now() + 750
  set({ spellAt: performance.now() + SPELL.every, spells: false })
}

/** What the scene still has to draw: see scene/Magic.tsx. */
export type CastFx = { kind: 'lift' | 'poof'; id: string } | { kind: 'cast'; by: string; to?: string; p?: THREE.Vector3; ms: number }
export const castFx: CastFx[] = []

const ends = new Map<string, ReturnType<typeof setTimeout>>()
const THING: Record<SpellId, string> = { rock: 'a rock', frog: 'a frog', rat: 'a rat', tree: 'a tree', bloom: '' }
export function gotSpell(m: Extract<ServerMsg, { t: 'spell' }>) {
  const s = get()
  castFx.push({ kind: 'cast', by: m.by, to: m.id, p: m.p && new THREE.Vector3(...m.p), ms: m.ms })
  const { id } = m
  if (!id) return
  set({ spelled: { ...s.spelled, [id]: m.as } })
  clearTimeout(ends.get(id))
  ends.set(id, setTimeout(() => {
    ends.delete(id)
    const { [id]: _, ...rest } = get().spelled
    set({ spelled: rest })
    castFx.push({ kind: 'poof', id })
  }, m.ms))
  if (id !== s.myId) return
  // Whatever you were doing stops: hands empty, feet on the ground
  hopOff()
  emote.until = 0
  set({ fly: false, spells: false, hold: null, armed: false, scope: false, reload: null, spelledUntil: performance.now() + m.ms })
  blip('tada')
  toast(`${s.players[m.by]?.name ?? 'Lalruanga'} turned you into ${THING[m.as]}!`)
}
