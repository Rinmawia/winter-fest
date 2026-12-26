import {
  Anim, type ItemId, type Pos, SPEAKER, SPEAKER_WHERE, type ServerMsg, type Speaker, type SpeakerDo, type SpeakerRoom, type SpeakerSong,
  cleanAndCensor, collide, groundAt, notASong, speakerOk, youtubeId,
} from '@winter-fest/shared'
import { type VideoInfo } from './youtube.ts'

interface Who { id: string; uid: string; tag: string; name: string; p: Pos; admin?: boolean; bot?: unknown }
interface Host {
  players: Map<string, Who>
  sendTo(id: string, m: ServerMsg): void
  sendAll(uid: string, m: ServerMsg): void
  all(m: ServerMsg): void
  has(uid: string, item: ItemId): boolean
  hushed(me: { id: string; muted?: boolean }): boolean
  video(id: string): Promise<VideoInfo | 'missing' | null>
}
interface Kept {
  uid: string
  pub: Speaker
  queue: SpeakerSong[]
  /** Invited people by wallet, and who was asked until when. */
  guests: Map<string, { tag: string; name: string }>
  asked: Map<string, number>
  /** When its owner left the fest, 0 while they are here. */
  gone: number
}
/** On a ride, a swing or a gym bar there is no ground to put it on. */
const ALOFT: ReadonlySet<number> = new Set([Anim.seat, Anim.swing, Anim.slide, Anim.pullup, Anim.lift, Anim.ride, Anim.fly, Anim.float, Anim.lifted, Anim.jump])
const r2 = (n: number) => Math.round(n * 100) / 100

/** The Bluetooth speakers people planted: where they stand, what they play and who may add songs. Kept in memory only. */
export class Speakers {
  private on = new Map<string, Kept>()
  private songs = 0
  private at = 0
  constructor(private h: Host) {}

  list = (): Speaker[] => [...this.on.values()].map((s) => s.pub)
  /** The ones this wallet owns or was invited to. */
  rooms = (uid: string): SpeakerRoom[] => [...this.on.values()].filter((s) => s.uid === uid || s.guests.has(uid)).map((s) => this.room(s))
  private room = (s: Kept): SpeakerRoom => ({ id: s.pub.id, queue: s.queue, guests: [...s.guests.values()] })
  private find = (id: unknown) => [...this.on.values()].find((s) => s.pub.id === id)
  private news(s: Kept) { this.h.all({ t: 'speaker', s: s.pub }) }
  private roomNews(s: Kept) {
    const room = this.room(s)
    for (const uid of [s.uid, ...s.guests.keys()]) this.h.sendAll(uid, { t: 'speakerRoom', room })
  }

  /** Once a second: songs that ran their length make room for the next, and speakers without an owner are packed up. */
  tick(now = Date.now()) {
    if (now - this.at < 1000) return
    this.at = now
    for (const s of [...this.on.values()]) {
      if (s.gone && now - s.gone > SPEAKER.keepMs) this.off(s.uid)
      else if (s.pub.song && s.pub.held === undefined && now >= s.pub.at + s.pub.song.secs * 1000) this.next(s)
    }
  }
  private next(s: Kept) {
    const had = s.pub.song !== null
    const song = s.queue.shift() ?? null
    if (!song && !had) return
    s.pub = { ...s.pub, song, at: song ? Date.now() + SPEAKER.leadMs : 0, held: undefined }
    this.news(s)
    if (song) this.roomNews(s)
  }
  /** Back on another visit, or after a lost connection. */
  came(uid: string) { const s = this.on.get(uid); if (s) s.gone = 0 }
  left(uid: string) {
    const s = this.on.get(uid)
    if (s && ![...this.h.players.values()].some((p) => p.uid === uid)) s.gone = Date.now()
  }
  /** Packed up, given away or taken by a moderator. */
  off(uid: string) {
    const s = this.on.get(uid)
    if (!s) return
    this.on.delete(uid)
    this.h.all({ t: 'speakerGone', id: s.pub.id })
  }

  async onMessage(me: Who, m: SpeakerDo) {
    const tell = (text: string) => this.h.sendTo(me.id, { t: 'notice', text })
    const mine = this.on.get(me.uid)
    switch (m.do) {
      case 'plant': return this.plant(me, tell)
      case 'pack':
        if (m.id === undefined || m.id === me.tag) return this.off(me.uid)
        if (me.admin) { const s = this.find(m.id); if (s) { this.h.sendAll(s.uid, { t: 'notice', text: 'A moderator packed up your speaker.' }); this.off(s.uid) } }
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
        if (!s) return tell('That speaker is gone.')
        if (s.uid === me.uid || s.guests.has(me.uid)) return
        const until = s.asked.get(me.uid) ?? 0
        s.asked.delete(me.uid)
        if (Date.now() > until) return tell('That invitation ran out. Ask them to invite you again.')
        if (s.guests.size >= SPEAKER.guests) return tell('That speaker has all the guests it can take.')
        s.guests.set(me.uid, { tag: me.tag, name: me.name })
        this.h.sendAll(s.uid, { t: 'notice', text: `${me.name} can add songs to your speaker now.` })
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
      case 'pause': {
        const { song, at, held } = mine.pub
        if (!song || (m.on === true) === (held !== undefined)) return
        const now = Date.now()
        mine.pub = m.on === true ? { ...mine.pub, held: Math.max(0, now - at) } : { ...mine.pub, at: now - held!, held: undefined }
        return this.news(mine)
      }
      case 'volume': {
        if (!Number.isFinite(m.vol)) return
        mine.pub = { ...mine.pub, vol: Math.round(Math.min(100, Math.max(0, m.vol))) }
        return this.news(mine)
      }
      case 'invite': {
        const to = this.h.players.get(String(m.to))
        if (!to || to.bot || to.uid === me.uid || mine.guests.has(to.uid)) return
        if (mine.guests.size >= SPEAKER.guests) return tell(`You can invite ${SPEAKER.guests} people.`)
        mine.asked.set(to.uid, Date.now() + SPEAKER.askMs)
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

  private plant(me: Who, tell: (text: string) => void) {
    if (!this.h.has(me.uid, SPEAKER.item)) return tell('Get a Bluetooth speaker from the Store first.')
    const [x, y, z, ry, anim] = me.p
    if (!speakerOk(x, z)) return tell(`No speakers here. Plant it in ${SPEAKER_WHERE}.`)
    if (ALOFT.has(anim) || y - groundAt(x, z, y) > 0.6) return tell('Stand on the ground to plant your speaker.')
    const spot = { x: x + Math.sin(ry) * SPEAKER.reach, y, z: z + Math.cos(ry) * SPEAKER.reach }
    // Never inside a tree or a wall, nor over a border
    collide(spot, 0.3)
    if (!speakerOk(spot.x, spot.z)) { spot.x = x; spot.z = z }
    for (const s of this.on.values()) {
      if (s.uid !== me.uid && Math.hypot(s.pub.p[0] - spot.x, s.pub.p[2] - spot.z) < SPEAKER.apart) return tell(`${s.pub.name}'s speaker is right here. Go a little further away, or ask them to invite you.`)
    }
    const p: Speaker['p'] = [r2(spot.x), r2(groundAt(spot.x, spot.z, y + 0.3)), r2(spot.z)]
    const had = this.on.get(me.uid)
    const s: Kept = had ?? { uid: me.uid, queue: [], guests: new Map(), asked: new Map(), gone: 0, pub: { id: me.tag, name: me.name, p, ry: 0, vol: SPEAKER.volume, song: null, at: 0 } }
    s.pub = { ...s.pub, name: me.name, p, ry: r2(ry) }
    this.on.set(me.uid, s)
    this.news(s)
    if (!had) this.roomNews(s)
  }

  private async add(me: Who, id: string, url: string, tell: (text: string) => void) {
    // Looked up again after YouTube answered, as anything may have changed by then
    const open = (): Kept | null => {
      const s = this.find(id)
      if (!s) return tell('That speaker is gone.'), null
      if (s.uid !== me.uid && !s.guests.has(me.uid)) return tell('Only people its owner invited can add songs.'), null
      if (s.queue.length >= SPEAKER.queue) return tell('The queue is full. Wait for a song to finish.'), null
      if (s.uid !== me.uid && s.queue.filter((q) => q.by === me.tag).length >= SPEAKER.each) return tell(`You already have ${SPEAKER.each} songs waiting. Add more once one has played.`), null
      return s
    }
    if (this.h.hushed(me) || !open()) return
    const vid = youtubeId(url)
    if (!vid) return tell('That does not look like a YouTube link. Copy it from the Share button on YouTube and paste it here.')
    const info = await this.h.video(vid)
    if (info === 'missing') return tell('YouTube has no video at that link.')
    if (!info) return tell('Could not check that video with YouTube just now. Try again in a minute.')
    if (!info.embeddable) return tell('The owner of that video does not let it play outside YouTube. Try another one.')
    if (info.live) return tell('Live streams cannot play on a speaker. Pick a song.')
    if (info.secs > SPEAKER.maxSecs) return tell(`Pick something under ${SPEAKER.maxSecs / 60} minutes long.`)
    // Songs only, like everything else other people hear (Rin)
    const why = notASong({ id: vid, ...info })
    if (why) return tell(why.replace('on the big screen', 'on a speaker'))
    const s = open()
    if (!s) return
    s.queue.push({ id: ++this.songs, vid, title: cleanAndCensor(info.title, 80), secs: info.secs || SPEAKER.guessSecs, by: me.tag, name: me.name })
    if (s.pub.song) this.roomNews(s)
    else this.next(s)
  }
}
