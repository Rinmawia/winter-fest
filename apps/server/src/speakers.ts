import {
  ashore, WATER, Anim, type ItemId, type Pos, PROJECTOR, type Planted, SPEAKER, SPEAKER_WHERE, type ServerMsg, type Speaker, type SpeakerDo, type SpeakerRoom, type SpeakerSong,
  cleanAndCensor, collide, groundAt, notASong, notForProjector, notForSpeaker, plantedId, plantedKind, soundOf, speakerOk, ownList, youtubeId, youtubeList,
} from '@winter-fest/shared'
import { type VideoInfo } from './youtube.ts'

interface Who { id: string; uid: string; tag: string; name: string; p: Pos; admin?: boolean; bot?: unknown }
interface Host {
  sql: <T = Record<string, string | number | null>>(q: TemplateStringsArray, ...v: (string | number | null)[]) => T[]
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  all(m: ServerMsg): void
  has(uid: string, item: ItemId): boolean
  hushed(me: { id: string; muted?: boolean }): boolean
  video(id: string): Promise<VideoInfo | 'missing' | null>
  playlist(id: string, most: number): Promise<(VideoInfo & { id: string })[] | 'missing' | null>
}
interface Kept {
  uid: string
  kind: Planted
  pub: Speaker
  queue: SpeakerSong[]
  /** Invited people by wallet, and who was asked until when. */
  guests: Map<string, { tag: string; name: string }>
  asked: Map<string, number>
  /** When its owner left the fest, 0 while they are here. */
  gone: number
  /** Speakers: it carries the sound of its owner's projector right now, and whether that stopped a song of its own. */
  lent?: { song: boolean }
}
/** What each is called, and what plays on it. */
const SAY = {
  speaker: { item: SPEAKER.item, full: 'Bluetooth speaker', name: 'speaker', one: 'track', many: 'tracks', apart: SPEAKER.apart, maxSecs: SPEAKER.maxSecs, max: `${SPEAKER.maxSecs / 3600} hours`, live: 'Pick a video that is not live.' },
  projector: { item: PROJECTOR.item, full: 'projector', name: 'projector', one: 'video', many: 'videos', apart: PROJECTOR.apart, maxSecs: PROJECTOR.maxSecs, max: `${PROJECTOR.maxSecs / 3600} hours`, live: 'Pick a movie or a song.' },
} as const
type Kind = (typeof SAY)[Planted]
const KINDS = ['speaker', 'projector'] as const
/** On a ride, a swing or a gym bar there is no ground to put it on. */
const ALOFT: ReadonlySet<number> = new Set([Anim.seat, Anim.swing, Anim.slide, Anim.pullup, Anim.lift, Anim.ride, Anim.fly, Anim.float, Anim.lifted, Anim.jump])
const r2 = (n: number) => Math.round(n * 100) / 100

/** The Bluetooth speakers and projectors people planted: where they stand, what they play and who may add to it. All of it outlives a restart of the server (Rin, 2026-12-27). */
export class Speakers {
  /** By kind and wallet: one of each for everybody. */
  private on = new Map<string, Kept>()
  private songs = 0
  private at = 0
  constructor(private h: Host) {}

  static tables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS planted (key TEXT PRIMARY KEY, data TEXT NOT NULL)`)
  }
  /** Everything stands where it stood. The clocks went on meanwhile, so what played is as far along as on everybody's page. */
  start(now = Date.now()) {
    for (const { key, data } of this.h.sql<{ key: string; data: string }>`SELECT key, data FROM planted`) {
      const k = JSON.parse(data) as Omit<Kept, 'guests' | 'asked'> & { guests: [string, { tag: string; name: string }][]; asked: [string, number][] }
      const s: Kept = { ...k, guests: new Map(k.guests), asked: new Map(k.asked) }
      // The restart threw its owner out as well, without a word
      s.gone ||= now + SPEAKER.backMs - SPEAKER.keepMs
      if (s.pub.on !== undefined) this.toBank(s, ashore(s.pub.p[0], s.pub.p[2]))
      this.on.set(key, s)
      this.songs = Math.max(this.songs, s.pub.song?.id ?? 0, ...s.queue.map((q) => q.id))
    }
  }
  private keep(s: Kept) {
    const key = `${s.kind}:${s.uid}`
    // Packed up in the meantime
    if (this.on.get(key) !== s) return
    this.h.sql`INSERT INTO planted (key, data) VALUES (${key}, ${JSON.stringify({ ...s, guests: [...s.guests], asked: [...s.asked] })}) ON CONFLICT (key) DO UPDATE SET data = excluded.data`
  }
  /** Packs up those whose owner is gone for too long. */
  private sweep(now: number) { for (const s of [...this.on.values()]) if (s.gone && now - s.gone > SPEAKER.keepMs) this.off(s.uid, s.kind) }

  /** For somebody who comes in. With nobody here the clock stands still, so what ran out since then goes first. */
  list(): Speaker[] {
    this.sweep(Date.now())
    return [...this.on.values()].map((s) => s.pub)
  }
  /** The ones this wallet owns or was invited to. */
  rooms = (uid: string): SpeakerRoom[] => [...this.on.values()].filter((s) => s.uid === uid || s.guests.has(uid)).map((s) => this.room(s))
  private room = (s: Kept): SpeakerRoom => ({ id: s.pub.id, queue: s.queue, guests: [...s.guests.values()] })
  private of = (kind: Planted, uid: string) => this.on.get(`${kind}:${uid}`)
  private find = (id: unknown) => [...this.on.values()].find((s) => s.pub.id === id)
  private news(s: Kept) {
    this.keep(s)
    this.h.all({ t: 'speaker', s: s.pub })
  }
  private roomNews(s: Kept) {
    this.keep(s)
    const room = this.room(s)
    for (const uid of [s.uid, ...s.guests.keys()]) this.h.sendAll(uid, { t: 'speakerRoom', room })
  }

  /** Once a second: songs that ran their length make room for the next, and speakers without an owner are packed up. */
  tick(now = Date.now()) {
    if (now - this.at < 1000) return
    this.at = now
    this.sweep(now)
    for (const s of this.on.values()) {
      if (s.pub.song && s.pub.held === undefined && now >= s.pub.at + s.pub.song.secs * 1000) this.next(s)
    }
    for (const s of this.on.values()) if (s.kind === 'speaker') this.lend(s)
  }
  /** While its owner's projector plays beside it, a speaker plays that sound, and its own songs wait. */
  private lend(s: Kept) {
    const film = this.of('projector', s.uid)
    const on = !!film?.pub.song && film.pub.held === undefined && soundOf(film.pub, [s.pub]) !== null
    if (on === (s.lent !== undefined)) return
    if (on) {
      s.lent = { song: s.pub.song !== null && s.pub.held === undefined }
      if (s.lent.song) this.hold(s, true)
      return this.keep(s)
    }
    const { song } = s.lent!
    s.lent = undefined
    if (song) this.hold(s, false)
    else if (!s.pub.song) this.next(s)
    this.keep(s)
  }
  private hold(s: Kept, on: boolean) {
    const { song, at, held } = s.pub
    if (!song || on === (held !== undefined)) return
    const now = Date.now()
    s.pub = on ? { ...s.pub, held: Math.max(0, now - at) } : { ...s.pub, at: now - held!, held: undefined }
    this.news(s)
  }
  private next(s: Kept) {
    const had = s.pub.song !== null
    // What comes after waits for the projector to be done
    const song = s.lent ? null : s.queue.shift() ?? null
    if (s.lent) s.lent.song = false
    if (!song && !had) return
    s.pub = { ...s.pub, song, at: song ? Date.now() + SPEAKER.leadMs : 0, held: undefined }
    this.news(s)
    if (song) this.roomNews(s)
  }
  /** Back on another visit, or after a lost connection. */
  came(uid: string) { for (const k of KINDS) { const s = this.of(k, uid); if (s?.gone) { s.gone = 0; this.keep(s) } } }
  left(uid: string) {
    if ([...this.h.players.values()].some((p) => p.uid === uid)) return
    for (const k of KINDS) { const s = this.of(k, uid); if (s) { s.gone = Date.now(); this.keep(s) } }
  }
  /** Packed up, given away or taken by a moderator. */
  off(uid: string, kind: Planted) {
    const s = this.of(kind, uid)
    if (!s) return
    this.on.delete(`${kind}:${uid}`)
    this.h.sql`DELETE FROM planted WHERE key = ${`${kind}:${uid}`}`
    this.h.all({ t: 'speakerGone', id: s.pub.id })
  }

  async onMessage(me: Who, m: SpeakerDo) {
    const tell = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const kind: Planted = m.kind === 'projector' ? 'projector' : 'speaker'
    const mine = this.of(kind, me.uid)
    switch (m.do) {
      case 'plant': return this.plant(me, kind, tell)
      case 'pack':
        if (m.id === undefined || m.id === plantedId(kind, me.tag)) return this.off(me.uid, kind)
        if (me.admin) { const s = this.find(m.id); if (s) { this.h.sendAll(s.uid, { t: 'notice', text: `A moderator packed up your ${s.kind}.` }); this.off(s.uid, s.kind) } }
        return
      case 'add': return this.add(me, m.id, String(m.url ?? '').slice(0, 300), tell)
      case 'remove': {
        const s = this.find(m.id)
        const i = s ? s.queue.findIndex((q) => q.id === m.song) : -1
        if (!s || i < 0 || (s.uid !== me.uid && s.queue[i].by !== me.tag)) return
        s.queue.splice(i, 1)
        return this.roomNews(s)
      }
      case 'join': {
        const s = this.find(m.id)
        if (!s) return tell(`That ${plantedKind(String(m.id))} is gone.`)
        if (s.uid === me.uid || s.guests.has(me.uid)) return
        const until = s.asked.get(me.uid) ?? 0
        s.asked.delete(me.uid)
        if (Date.now() > until) return tell('That invitation ran out. Ask them to invite you again.')
        if (s.guests.size >= SPEAKER.guests) return tell(`That ${s.kind} has all the guests it can take.`)
        s.guests.set(me.uid, { tag: me.tag, name: me.name })
        this.h.sendAll(s.uid, { t: 'notice', text: `${me.name} can add ${SAY[s.kind].many} to your ${s.kind} now.` })
        return this.roomNews(s)
      }
      case 'leave': {
        const s = this.find(m.id)
        if (s) this.part(s, me.uid)
        return
      }
    }
    // The rest is for the owner alone
    if (!mine) return
    switch (m.do) {
      case 'skip': return this.next(mine)
      case 'clear':
        mine.queue = []
        return this.roomNews(mine)
      case 'pause':
        if (mine.lent && m.on !== true) return tell('Your speaker is playing the sound of your projector. Pause the projector first.')
        return this.hold(mine, m.on === true)
      case 'seek': {
        const { song, held } = mine.pub
        if (!song || !Number.isFinite(m.to)) return
        const to = Math.round(Math.min(song.secs - 1, Math.max(0, m.to)) * 1000)
        mine.pub = held === undefined ? { ...mine.pub, at: Date.now() - to } : { ...mine.pub, held: to }
        return this.news(mine)
      }
      case 'volume': {
        if (!Number.isFinite(m.vol)) return
        mine.pub = { ...mine.pub, vol: Math.round(Math.min(100, Math.max(0, m.vol))) }
        return this.news(mine)
      }
      case 'aim': {
        if (kind !== 'projector' || ![m.ry, m.up, m.size].every(Number.isFinite)) return
        const within = (n: number, [lo, hi]: readonly [number, number]) => r2(Math.min(hi, Math.max(lo, n)))
        mine.pub = { ...mine.pub, ry: Math.round((m.ry % (Math.PI * 2)) * 1000) / 1000, up: within(m.up, PROJECTOR.ups), size: within(m.size, PROJECTOR.sizes) }
        return this.news(mine)
      }
      case 'invite': {
        const to = this.h.players.get(String(m.to))
        if (!to || to.bot || to.uid === me.uid || mine.guests.has(to.uid)) return
        if (mine.guests.size >= SPEAKER.guests) return tell(`You can invite ${SPEAKER.guests} people.`)
        mine.asked.set(to.uid, Date.now() + SPEAKER.askMs)
        this.keep(mine)
        return this.h.sendTo(to.id, { t: 'speakerAsk', id: mine.pub.id, from: me.id, name: me.name })
      }
      case 'uninvite': {
        const uid = [...mine.guests].find(([, g]) => g.tag === m.tag)?.[0]
        if (uid) this.part(mine, uid)
      }
    }
  }
  private part(s: Kept, uid: string) {
    if (!s.guests.delete(uid)) return
    this.h.sendAll(uid, { t: 'speakerOut', id: s.pub.id })
    this.roomNews(s)
  }

  private plant(me: Who, kind: Planted, tell: (text: string) => void) {
    if (!this.h.has(me.uid, SAY[kind].item)) return tell(`Get a ${SAY[kind].full} from the Store first.`)
    const [x, y, z, ry, anim] = me.p
    if (!speakerOk(x, z)) return tell(`No ${kind}s here. Plant it in ${SPEAKER_WHERE}.`)
    if (ALOFT.has(anim) || y - groundAt(x, z, y) > 0.6) return tell(`Stand on the ground to plant your ${kind}.`)
    const spot = { x: x + Math.sin(ry) * SPEAKER.reach, y, z: z + Math.cos(ry) * SPEAKER.reach }
    // Beside your other one, not inside it
    const other = this.of(kind === 'speaker' ? 'projector' : 'speaker', me.uid)
    if (other && Math.hypot(other.pub.p[0] - spot.x, other.pub.p[2] - spot.z) < 0.7) { spot.x += Math.cos(ry) * 0.9; spot.z -= Math.sin(ry) * 0.9 }
    // Never inside a tree or a wall, nor over a border
    collide(spot, 0.3)
    if (!speakerOk(spot.x, spot.z)) { spot.x = x; spot.z = z }
    for (const s of this.on.values()) {
      if (s.kind === kind && s.uid !== me.uid && Math.hypot(s.pub.p[0] - spot.x, s.pub.p[2] - spot.z) < SAY[kind].apart) return tell(`${s.pub.name}'s ${kind} is right here. Go a little further away, or ask them to invite you.`)
    }
    const p: Speaker['p'] = [r2(spot.x), r2(groundAt(spot.x, spot.z, y + 0.3)), r2(spot.z)]
    const had = this.of(kind, me.uid)
    const s = had ?? this.fresh(me, kind)
    // Off a floaty as well, if it was on one
    const { on: _, ...pub } = s.pub
    s.pub = { ...pub, name: me.name, p, ry: r2(ry) }
    this.on.set(`${kind}:${me.uid}`, s)
    this.news(s)
    if (!had) this.roomNews(s)
  }

  /** Onto a floaty, planted already or not. What it plays goes on. */
  dock(me: Who, craft: number, at: { x: number; z: number; ry: number }): boolean {
    const tell = (text: string) => { this.h.sendTo(me.id, { t: 'notice', text }); return false }
    if (!this.h.has(me.uid, SPEAKER.item)) return tell('Get a Bluetooth speaker from the Store first.')
    const there = [...this.on.values()].find((s) => s.pub.on === craft)
    if (there && there.uid !== me.uid) return tell(`${there.pub.name}'s speaker is on it already.`)
    const had = this.of('speaker', me.uid)
    const s = had ?? this.fresh(me, 'speaker')
    s.pub = { ...s.pub, name: me.name, p: [r2(at.x), WATER, r2(at.z)], ry: 0, on: craft }
    this.on.set(`speaker:${me.uid}`, s)
    this.news(s)
    if (!had) this.roomNews(s)
    return true
  }
  /** Off that floaty and onto the bank: of whoever asks, or whosever it is. */
  undock(craft: number, at: { x: number; z: number }, uid?: string) {
    for (const s of this.on.values()) if (s.pub.on === craft && (!uid || s.uid === uid)) { this.toBank(s, at); this.news(s) }
  }
  private toBank(s: Kept, at: { x: number; z: number }) {
    const { on: _, ...pub } = s.pub
    s.pub = { ...pub, p: [r2(at.x), r2(groundAt(at.x, at.z, WATER + 0.5)), r2(at.z)] }
  }
  private fresh = (me: Who, kind: Planted): Kept => ({ uid: me.uid, kind, queue: [], guests: new Map(), asked: new Map(), gone: 0, pub: { id: plantedId(kind, me.tag), name: me.name, p: [0, 0, 0], ry: 0, vol: SPEAKER.volume, song: null, at: 0 } })

  private async add(me: Who, id: string, url: string, tell: (text: string) => void) {
    const what = SAY[plantedKind(String(id))]
    // Looked up again after YouTube answered, as anything may have changed by then
    const open = (): Kept | null => {
      const s = this.find(id)
      if (!s) return tell(`That ${what.name} is gone.`), null
      if (s.uid !== me.uid && !s.guests.has(me.uid)) return tell(`Only people its owner invited can add ${what.many}.`), null
      if (s.queue.length >= SPEAKER.queue) return tell(`The queue is full. Wait for a ${what.one} to finish.`), null
      if (s.uid !== me.uid && s.queue.filter((q) => q.by === me.tag).length >= SPEAKER.each) return tell(`You already have ${SPEAKER.each} ${what.many} waiting. Add more once one has played.`), null
      return s
    }
    if (this.h.hushed(me) || !open()) return
    const vid = youtubeId(url)
    const list = vid ? null : youtubeList(url)
    if (list) return this.addList(me, list, what, open, tell)
    if (!vid) return tell('That does not look like a YouTube link. Copy it from the Share button on YouTube and paste it here.')
    const info = await this.h.video(vid)
    if (info === 'missing') return tell('YouTube has no video at that link.')
    if (!info) return tell('Could not check that video with YouTube just now. Try again in a minute.')
    const why = this.refuse(what, { id: vid, ...info })
    if (why) return tell(why)
    const s = open()
    if (!s) return
    s.queue.push(this.track(me, what, { id: vid, ...info }))
    if (s.pub.song || s.lent) this.roomNews(s)
    else this.next(s)
  }
  /** Why a video cannot play on it, in words for the player, or null. */
  private refuse(what: Kind, v: VideoInfo & { id: string }): string | null {
    if (!v.embeddable) return 'The owner of that video does not let it play outside YouTube. Try another one.'
    if (v.live) return `Live streams cannot play on a ${what.name}. ${what.live}`
    if (v.away) return 'That video does not play in India. Try another one.'
    if (v.secs > what.maxSecs) return `Pick something under ${what.max} long.`
    return what.name === 'projector' ? notForProjector(v) : notForSpeaker(v)
  }
  private track = (me: Who, what: Kind, v: VideoInfo & { id: string }): SpeakerSong => ({
    id: ++this.songs, vid: v.id, title: cleanAndCensor(v.title, 80), by: me.tag, name: me.name,
    secs: v.secs || (what.name === 'projector' ? PROJECTOR.guessSecs : notASong(v) ? SPEAKER.longSecs : SPEAKER.guessSecs),
  })
  /** Adds what may play from a playlist, in its order, as far as there is room (Rin, 2026-12-28). */
  private async addList(me: Who, list: string, what: Kind, open: () => Kept | null, tell: (text: string) => void) {
    if (ownList(list)) return tell('YouTube makes that list just for you, so it cannot be read here. Use a playlist that is public or unlisted.')
    const got = await this.h.playlist(list, SPEAKER.queue)
    if (got === 'missing') return tell('YouTube has no public playlist at that link. A private one has to be made public or unlisted first.')
    if (!got) return tell('Could not read that playlist from YouTube just now. Try again in a minute.')
    const fine = got.filter((v) => !this.refuse(what, v))
    if (!fine.length) return tell(`Nothing in that playlist can play on a ${what.name}.`)
    const s = open()
    if (!s) return
    const room = Math.min(SPEAKER.queue - s.queue.length, s.uid === me.uid ? Infinity : SPEAKER.each - s.queue.filter((q) => q.by === me.tag).length)
    const added = fine.slice(0, room)
    s.queue.push(...added.map((v) => this.track(me, what, v)))
    const out = got.length - fine.length
    tell(`Added ${added.length} ${added.length === 1 ? what.one : what.many} from the playlist.${added.length < fine.length ? ' There was no room for the rest.' : ''}${out ? ` ${out} cannot play here.` : ''}`)
    if (s.pub.song || s.lent) this.roomNews(s)
    else this.next(s)
  }
}
