import { hasPassenger, isPassenger } from './jobs.ts'
import { AURA_R, Anim, type LegendId, POWERS, SPELL, type ServerMsg, type SpellId, bowRing, hill, seatOf, teamOf } from '@winter-fest/shared'
import * as THREE from 'three'
import { follow, hopOff, inMatch } from './actions.ts'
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
  if (hasPassenger(s) || isPassenger(s)) return toast('Not on the scooter. Finish the trip first.')
  if (!canFly(s)) return toast('You can\'t fly from here.')
  hopOff()
  emote.until = 0
  set({ fly: true })
  castFx.push({ kind: 'lift', id: s.myId })
  blip('swoosh')
  toast(s.touch ? 'You are flying. Hold jump to rise, tap Fly to land.' : 'You are flying. Hold Space to rise, press Y to land.')
}

/** Everyone a spell can reach from where you stand. */
export function spellTargets(): Ent[] {
  const s = get()
  return [...ents.values()].filter((e) => s.players[e.id] && !s.blocked.includes(e.id) && !s.spelled[e.id] && teamOf(s.war, e.id) < 0 && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) <= SPELL.reach)
}
/** Where those players are on the screen while a spell is in hand, kept by scene/Magic.tsx: the middle of the body, and how far from it still counts. */
export const aim: { spots: { id: string; x: number; y: number; r: number }[]; over: string | null } = { spots: [], over: null }
/** The player under a tap or the mouse, forgiving a near miss. */
export function spotAt(x: number, y: number, slack = 28): string | null {
  let best: string | null = null
  let score = 1
  for (const a of aim.spots) {
    const k = Math.hypot((x - a.x) / (a.r * 0.6 + slack), (y - a.y) / (a.r + slack))
    if (k < score) { score = k; best = a.id }
  }
  return best
}
export const spellWait = (now = performance.now()) => Math.max(0, get().spellAt - now)
/** A tap on a spell: Bloom happens at once, the others wait in hand for a tap on a player. The same spell again puts it away. */
export function chooseSpell(as: SpellId) {
  const s = get()
  if (!isMagician(s) || inMatch(s) || mySpell(s)) return
  if (spellWait() > 0) return toast(`Your magic is back in ${Math.ceil(spellWait() / 1000)} s.`)
  if (as === 'bloom') return castSpell(as)
  aim.over = null
  set({ wand: s.wand === as ? null : as })
  blip('tap')
}
let castAt = -1e9
/** Whether a click belongs to the spell in hand, including the click that just cast it. */
export const wanding = () => !!get().wand || performance.now() - castAt < 350
/** A tap or click in the world with a spell in hand. */
export function castAtSpot(x: number, y: number, slack?: number) {
  const { wand } = get()
  const id = wand && spotAt(x, y, slack)
  if (id) castSpell(wand, ents.get(id))
  else if (wand) toast(`${get().touch ? 'Tap' : 'Click'} a player with a ring round them.`)
}
function castSpell(as: SpellId, e?: Ent) {
  const s = get()
  if (as === 'bloom') {
    const x = me.pos.x - Math.sin(cam.yaw) * 3.5
    const z = me.pos.z - Math.cos(cam.yaw) * 3.5
    send({ t: 'spell', as, p: [x, me.pos.y - (s.fly ? me.pos.y - hill(x, z) : 0), z] })
  } else {
    if (!e) return
    send({ t: 'spell', as, to: e.id })
    me.ry = Math.atan2(e.pos.x - me.pos.x, e.pos.z - me.pos.z)
  }
  castAt = performance.now()
  emote.code = Anim.cast
  emote.until = castAt + 750
  set({ spellAt: castAt + SPELL.every, spells: false, wand: null })
}

// ---- The one power of each other skin ----

export const myPower = (s: State = get()) => { const id = s.players[s.myId]?.look.legend; return id && POWERS[id] }
/** What you do yourself while your power goes off. */
const POWER_POSE: Partial<Record<LegendId, { code: number; ms: number }>> = {
  phung: { code: Anim.roar, ms: 2400 }, lal: { code: Anim.call, ms: 3200 }, vanapa: { code: Anim.call, ms: 2600 }, khuavang: { code: Anim.float, ms: 2600 },
}
export function usePower() {
  const s = get()
  const w = myPower(s)
  if (!w || inMatch(s) || mySpell(s)) return
  if (spellWait() > 0) return toast(`${w.name} is back in ${Math.ceil(spellWait() / 1000)} s.`)
  send({ t: 'power' })
  set({ spellAt: performance.now() + w.every })
}

/** What powers do to your own avatar, read by stepMe in scene/Players.tsx. */
export const force: {
  /** Sent somewhere, to bow or cower there. */
  hold: { x: number; z: number; face: number; anim: number; since: number; until: number; there: boolean } | null
  /** Pushed, in metres a second, dying away. */
  x: number; z: number
  /** Thrown up a little off the ground, once. */
  kick: number
} = { hold: null, x: 0, z: 0, kick: 0 }
/** Vanapas with their aura up, until when (performance time). */
export const auras = new Map<string, number>()

export type PowerMsg = Extract<ServerMsg, { t: 'power' }>
/** What a power does on your page when it goes off, and to you if you were caught. `caught` is your place in the ids, or -1. How it looks is in scene/Magic.tsx. */
export const POWER_FX: Partial<Record<LegendId, (m: PowerMsg, caught: number) => void>> = {
  phung: (m, caught) => {
    if (caught < 0) return
    const face = Math.atan2(me.pos.x - m.p[0], me.pos.z - m.p[2])
    grab({ x: me.pos.x, z: me.pos.z, face, anim: Anim.cower, ms: POWERS.phung!.hold })
  },
  lal: (m, caught) => {
    if (caught < 0) return
    const a = m.turn + (caught / m.ids.length) * Math.PI * 2
    const r = bowRing(m.ids.length)
    grab({ x: m.p[0] + Math.sin(a) * r, z: m.p[2] + Math.cos(a) * r, face: a + Math.PI, anim: Anim.bow, ms: m.ms })
    toast(`${get().players[m.by]?.name ?? 'The chief'} calls. You gather and bow.`)
  },
  vanapa: (m, caught) => {
    auras.set(m.by, performance.now() + m.ms)
    if (caught < 0) return
    const dx = me.pos.x - m.p[0]
    const dz = me.pos.z - m.p[2]
    const d = Math.hypot(dx, dz) || 1
    // Lands everyone just outside its reach, however near they stood
    const v = Math.max(5, (POWERS.vanapa!.reach + 0.5 - d) * PUSH_FADE)
    force.x = (dx / d) * v
    force.z = (dz / d) * v
    force.kick = 4.2
    follow(null)
  },
  khuavang: (m) => set({ hush: { x: m.p[0], z: m.p[2], until: performance.now() + m.ms } }),
}
/** How fast a push dies away, per second. */
export const PUSH_FADE = 2.6
function grab({ ms, ...at }: { x: number; z: number; face: number; anim: number; ms: number }) {
  const now = performance.now()
  hopOff()
  follow(null)
  emote.until = 0
  force.hold = { ...at, since: now, until: now + ms, there: false }
  set({ fly: false, spells: false, wand: null })
}
export function gotPower(m: PowerMsg) {
  const s = get()
  if (s.blocked.includes(m.by)) return
  castFx.push({ kind: 'power', m })
  if (m.by === s.myId) {
    const p = POWER_POSE[m.as]
    if (p) { emote.code = p.code; emote.until = performance.now() + p.ms }
  }
  POWER_FX[m.as]?.(m, inMatch(s) ? -1 : m.ids.indexOf(s.myId))
}
/** Pushes you off anyone with an aura up, a little every frame. */
export function stepAuras(dt: number, now: number) {
  for (const [id, until] of auras) {
    if (now > until) { auras.delete(id); continue }
    const e = id === me.id ? null : ents.get(id)
    if (!e || Math.abs(e.pos.y - me.pos.y) > 2.5) continue
    const dx = me.pos.x - e.pos.x
    const dz = me.pos.z - e.pos.z
    const d = Math.hypot(dx, dz) || 0.01
    if (d >= AURA_R) continue
    const k = (30 * (1 - d / AURA_R) + 14) * dt
    force.x += (dx / d) * k
    force.z += (dz / d) * k
  }
}
const marks = new Map<string, ReturnType<typeof setTimeout>>()
/** Someone broke Khuavang's silence: it is over, and they wear the mark for a while. */
export function gotMole({ id, ms }: { id: string; ms: number }) {
  const s = get()
  set({ hush: null, moles: { ...s.moles, [id]: true } })
  clearTimeout(marks.get(id))
  marks.set(id, setTimeout(() => { marks.delete(id); const { [id]: _, ...rest } = get().moles; set({ moles: rest }) }, ms))
  castFx.push({ kind: 'poof', id })
  if (id === s.myId) toast('You spoke first, so Khuavang left its mark on your cheek.')
  else if (s.inHush) toast(`${s.players[id]?.name ?? 'Someone'} spoke first and got Khuavang's mark.`)
}

/** What the scene still has to draw: see scene/Magic.tsx. */
export type CastFx = { kind: 'lift' | 'poof'; id: string } | { kind: 'cast'; by: string; to?: string; p?: THREE.Vector3; ms: number } | { kind: 'power'; m: PowerMsg }
export const castFx: CastFx[] = []

const ends = new Map<string, ReturnType<typeof setTimeout>>()
const THING: Record<Exclude<SpellId, 'lift' | 'bloom'>, string> = { rock: 'a rock', frog: 'a frog', rat: 'a rat', tree: 'a tree' }
export function gotSpell(m: Extract<ServerMsg, { t: 'spell' }>) {
  const s = get()
  castFx.push({ kind: 'cast', by: m.by, to: m.id, p: m.p && new THREE.Vector3(...m.p), ms: m.ms })
  const { id } = m
  if (!id) return
  set({ spelled: { ...s.spelled, [id]: m.as } })
  clearTimeout(ends.get(id))
  ends.set(id, setTimeout(() => unspell(id), m.ms))
  if (id !== s.myId) return
  // Whatever you were doing stops: hands empty, feet on the ground
  hopOff()
  emote.until = 0
  force.hold = null
  set({ fly: false, spells: false, wand: null, hold: null, armed: false, scope: false, reload: null, spelledUntil: performance.now() + m.ms })
  blip('tada')
  const by = s.players[m.by]?.name ?? 'Lalruanga'
  toast(m.as === 'lift' ? `${by} lifts you into the air!` : m.as === 'bloom' ? '' : `${by} turned you into ${THING[m.as]}!`)
}
function unspell(id: string) {
  ends.delete(id)
  const { [id]: _, ...rest } = get().spelled
  set({ spelled: rest })
  castFx.push({ kind: 'poof', id })
}
