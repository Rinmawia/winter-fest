import { type CoinKind, FLOOR, type FloorTurn, type Pos, type ServerMsg, floorFar } from '@winter-fest/shared'

interface Who { id: string; uid: string; device?: string; name: string; p: Pos; bot?: unknown }
interface Host {
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  all(m: ServerMsg): void
  coins(uid: string): number
  book(uid: string, delta: number, kind: CoinKind, ref: string): boolean
}
interface Turn extends FloorTurn { uid: string; from: Map<string, number> }

/** The dance floor in Ramhlun North: whose turn it is, and the coins the people around it give. */
export class Floor {
  private on = new Map<string, Turn>()
  private rest = new Map<string, number>()
  constructor(private h: Host) {}

  list = (): FloorTurn[] => [...this.on.values()].map(({ id, until, got }) => ({ id, until, got }))
  private tell() { this.h.all({ t: 'floor', on: this.list() }) }

  step(me: Who, open: boolean) {
    const now = Date.now()
    if (this.on.has(me.id)) return
    const again = this.rest.get(me.uid) ?? 0
    const no = (text: string, at = 0) => this.h.sendTo(me.id, { t: 'floorOver', got: 0, again: at, text })
    if (!open) return no('The dance floor is closed for now.')
    if (floorFar(me.p[0], me.p[2]) > 3) return no('Walk onto the dance floor to dance.')
    if (now < again) return no(`Catch your breath. You can dance again in ${Math.ceil((again - now) / 1000)} s.`, again)
    if ([...this.on.values()].some((t) => t.uid === me.uid)) return no('You are already dancing on another screen.')
    if (this.on.size >= FLOOR.most) return no('The dance floor is full. Wait for the next turn.', now + 5000)
    this.on.set(me.id, { id: me.id, uid: me.uid, until: now + FLOOR.turnMs, got: 0, from: new Map() })
    this.tell()
  }
  leave(id: string, text = '') {
    const t = this.on.get(id)
    if (!t) return
    this.on.delete(id)
    const again = Date.now() + FLOOR.restMs
    this.rest.set(t.uid, again)
    this.h.sendTo(id, { t: 'floorOver', got: t.got, again, text })
    this.tell()
  }
  /** The No Vehicle Zone went off, and the floor with it. */
  close() { for (const id of [...this.on.keys()]) this.leave(id, 'The dance floor closed.') }
  tick() {
    const now = Date.now()
    for (const t of [...this.on.values()]) {
      const p = this.h.players.get(t.id)
      // Walking off ends the turn on their own page; this is for whoever does not say so
      if (now >= t.until || !p || floorFar(p.p[0], p.p[2]) > 4) this.leave(t.id)
    }
    for (const [uid, at] of this.rest) if (now >= at) this.rest.delete(uid)
  }

  give(me: Who, to: string, n: unknown) {
    const no = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    if (!(FLOOR.gifts as readonly unknown[]).includes(n)) return
    const coins = n as number
    const turn = this.on.get(to)
    const p = this.h.players.get(to)
    if (!turn || !p) return no('Their turn on the dance floor is over.')
    // Coins stay between two people: not to yourself, nor from a second account in the same browser
    if (turn.uid === me.uid || (me.device && me.device === p.device)) return no('You cannot give coins to yourself.')
    if (floorFar(me.p[0], me.p[2]) > FLOOR.reach + 3) return no('Come closer to the dance floor first.')
    const given = turn.from.get(me.uid) ?? 0
    if (given + coins > FLOOR.giftMost) return no(`You can give ${p.name} ${FLOOR.giftMost} coins in one turn.`)
    if (this.h.coins(me.uid) < coins) return no('You need more coins for that.')
    const ref = `floor:${crypto.randomUUID()}`
    // No await in here, so the same coins cannot be given twice
    if (!this.h.book(me.uid, -coins, 'cheer', ref)) return
    this.h.book(turn.uid, coins, 'cheerPay', ref)
    turn.from.set(me.uid, given + coins)
    turn.got += coins
    this.h.all({ t: 'floorGift', to, from: me.id, name: me.name, coins, got: turn.got })
  }
}
