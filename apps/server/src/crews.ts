import {
  type ClientMsg, INV_ASK_MS, INV_CREW, INV_H, INV_HIT_MAX, INV_LIVES, INV_SILENT_MS, INV_W, type InvCrew, type InvShip, type ServerMsg, invCleared, invHit, invNext, invStart, teamOf, type War,
} from '@winter-fest/shared'
import type { Player } from './index.ts'

interface Host { players: Map<string, Player>; war: War; sendTo(id: string, m: ServerMsg): void }
interface Mate { ship: InvShip; name: string; at: number; out: boolean }
interface Crew extends InvCrew { mates: Map<string, Mate>; /** Invaders hit since the last news. */ hurt: Set<number>; ticks: number }

const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0)

/**
 * Frost Invaders played together. The browsers fly the ships, work out where the invaders are and say
 * what they hit; here is only who is in a crew, the invaders' health, and when the next wave comes.
 */
export class Crews {
  /** By member, so each crew is in here once for everybody in it. */
  of = new Map<string, Crew>()
  constructor(private h: Host) {}

  news(c: Crew) {
    const { host, members, run, last } = c
    for (const id of members) this.h.sendTo(id, { t: 'invCrew', crew: { host, members, run, last } })
  }
  tell(id: string, text: string) {
    this.h.sendTo(id, { t: 'notice', text })
  }
  /** Someone in a Gel Blaster match cannot also be here. */
  busy = (id: string) => teamOf(this.h.war, id) >= 0

  open(me: Player) {
    const had = this.of.get(me.id)
    if (had) return this.news(had)
    if (this.busy(me.id)) return this.tell(me.id, 'Finish your Gel Blaster match first.')
    const c: Crew = { host: me.id, members: [], run: null, last: null, mates: new Map(), hurt: new Set(), ticks: 0 }
    this.add(c, me)
  }
  add(c: Crew, me: Player) {
    c.members = [...c.members, me.id]
    c.mates.set(me.id, { ship: { id: me.id, x: INV_W / 2, y: INV_H - 60, p: 1, l: INV_LIVES, s: 0 }, name: me.name, at: Date.now(), out: false })
    this.of.set(me.id, c)
    this.news(c)
  }
  ask(me: Player, id: string) {
    const c = this.of.get(me.id)
    const to = this.h.players.get(id)
    if (!c || !to || to.id === me.id || c.members.includes(id)) return
    if (c.members.length >= INV_CREW) return this.tell(me.id, `Your crew is full, ${INV_CREW} at most.`)
    if (to.bot || this.busy(id)) return this.tell(me.id, `${to.name} can't play right now.`)
    ;(to.invAsks ??= new Map()).set(me.id, Date.now())
    this.h.sendTo(id, { t: 'invAsk', from: me.id })
    this.tell(me.id, `Invited ${to.name} to Frost Invaders.`)
  }
  join(me: Player, from: string) {
    const at = me.invAsks?.get(from)
    me.invAsks?.delete(from)
    if (!at || Date.now() - at > INV_ASK_MS) return this.tell(me.id, 'That invite ran out.')
    const c = this.of.get(from)
    if (!c) return this.tell(me.id, 'They have stopped playing.')
    if (c.members.includes(me.id)) return this.news(c)
    if (c.members.length >= INV_CREW) return this.tell(me.id, 'That crew is full.')
    if (this.busy(me.id)) return this.tell(me.id, 'Finish your Gel Blaster match first.')
    this.leave(me.id)
    this.add(c, me)
  }
  leave(id: string) {
    const c = this.of.get(id)
    if (!c) return
    this.of.delete(id)
    c.members = c.members.filter((m) => m !== id)
    c.mates.delete(id)
    if (c.host === id) c.host = c.members[0] ?? ''
    this.h.sendTo(id, { t: 'invCrew', crew: null })
    this.news(c)
  }
  go(me: Player) {
    const c = this.of.get(me.id)
    if (!c || c.host !== me.id || c.run) return
    const now = Date.now()
    c.run = invStart(Math.floor(Math.random() * 2 ** 31), c.members.length, now)
    c.hurt.clear()
    for (const m of c.mates.values()) Object.assign(m, { at: now, out: false, ship: { ...m.ship, p: 1, l: INV_LIVES, s: 0 } })
    this.news(c)
  }
  heard(me: Player, m: Extract<ClientMsg, { t: 'inv' }>) {
    const c = this.of.get(me.id)
    const mate = c?.mates.get(me.id)
    if (!c?.run || !mate) return
    mate.at = Date.now()
    mate.ship = { id: me.id, x: num(m.x, INV_W), y: num(m.y, INV_H), p: num(m.p, 9), l: num(m.l, 9), s: num(m.s, 1e7) }
    // Hits and losses from the wave before mean nothing in this one
    if (m.w !== c.run.wave) return
    mate.out = mate.ship.l === 0
    if (Array.isArray(m.h)) {
      for (const hit of m.h.slice(0, 40)) if (Array.isArray(hit) && invHit(c.run, hit[0], Math.min(INV_HIT_MAX, Number(hit[1])))) c.hurt.add(hit[0])
    }
  }
  tick() {
    if (!this.of.size) return
    const now = Date.now()
    for (const c of new Set(this.of.values())) {
      if (!c.run) continue
      for (const [id, m] of c.mates) {
        if (now - m.at < INV_SILENT_MS) continue
        this.leave(id)
        this.tell(id, 'You left your Frost Invaders crew.')
      }
      if (!c.members.length) continue
      const run = c.run
      if (invCleared(run, now)) {
        // Whoever was out comes back with the new wave
        c.run = invNext(run, c.members.length, now)
        c.hurt.clear()
        for (const m of c.mates.values()) m.out = false
        this.news(c)
        continue
      }
      if ([...c.mates.values()].every((m) => m.out)) {
        c.last = { wave: run.wave, list: [...c.mates].map(([id, m]) => ({ id, name: m.name, score: m.ship.s })).sort((a, b) => b.score - a.score) }
        c.run = null
        this.news(c)
        continue
      }
      const ships = [...c.mates.values()].map((m) => m.ship)
      const m: ServerMsg = { t: 'inv', now, w: run.wave, ships }
      // Now and then all of it, so a hit that got lost on the way is noticed and made again
      if (++c.ticks % 15 === 0) m.all = run.hp
      else if (c.hurt.size) m.hp = [...c.hurt].map((i) => [i, run.hp[i]])
      if (!m.all) c.hurt.clear()
      for (const id of c.members) this.h.sendTo(id, m)
    }
  }
}
