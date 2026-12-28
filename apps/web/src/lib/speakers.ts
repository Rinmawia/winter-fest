import { type Planted, RN, RN_LAP, RN_RISE, SPEAKER, SPEAKER_WHERE, type Speaker, type SpeakerDo, type SpeakerMsg, type SpeakerRoom, inside, lapsTo, plantedId, plantedKind, soundOf, speakerGain, speakerOk } from '@winter-fest/shared'
import { create } from 'zustand'
import { blip } from './audio.ts'
import { loadLocal, saveLocal } from './cookies.ts'
import { send } from './net.ts'
import { floatSpeaker, myFloaty, onFloaty, speakerSlot } from './river.ts'
import { me, serverNow } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** Planted Bluetooth speakers and projectors as this page knows them. The server keeps them, see speakers.ts there; stallMusic.ts plays the speakers, scene/projectorPlayer.ts the projectors. */
interface Ask { id: string; from: string; name: string; until: number }
interface State {
  list: Speaker[]
  /** Queues of my own and of those I was invited to. */
  rooms: SpeakerRoom[]
  asks: Ask[]
  /** The one I hear right now. */
  hear: string | null
  /** The browser holds its sound back until a tap on the video. */
  blocked: boolean
  /** I turned the sound of everybody's speakers off for myself. */
  off: boolean
  /** The one open in the app, when it was picked there or out in the world. */
  view: string | null
}
export const useSpeakers = create<State>(() => ({ list: [], rooms: [], asks: [], hear: null, blocked: false, off: loadLocal('speakersOff', false), view: null }))
const st = useSpeakers.getState
const put = useSpeakers.setState

export const myTag = () => get().players[get().myId]?.tag ?? ''
export const myPlanted = (kind: Planted) => st().list.find((s) => s.id === plantedId(kind, myTag()))
export const tell = (m: SpeakerDo) => send({ t: 'speaker', ...m })
/** Opens the app of a speaker or a projector, at `id`, at your own ('mine') or where it was. */
export const openPlanted = (kind: Planted, id: string | null) => { put({ view: id }); set({ phone: kind, bag: false, modal: null }) }
export const openSpeaker = (id: string) => openPlanted(plantedKind(id), id)
export function speakersOff(off: boolean) {
  saveLocal('speakersOff', off)
  put({ off })
}

export function speakerWelcome(list: Speaker[], rooms: SpeakerRoom[]) { put({ list, rooms, asks: [] }) }
export function gotSpeaker(m: SpeakerMsg) {
  const { list, rooms, asks, view } = st()
  switch (m.t) {
    case 'speaker': {
      // Still being adjusted here: what comes back is a moment old
      let s = aimed && m.s.id === plantedId('projector', myTag()) && performance.now() - aimed.at < 1500 ? { ...m.s, ...aimed.v } : m.s
      if (sought && sought.id === s.id && sought.song === s.song?.id && performance.now() - sought.at < 1500) {
        const to = sought.to + (s.held === undefined ? (performance.now() - sought.at) / 1000 : 0)
        if (Math.abs(secsIn(s) - to) > 2) s = placed(s, to)
      }
      const had = list.some((x) => x.id === s.id)
      put({ list: had ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s] })
      // Just planted: on to picking the music
      if (!had && s.id === plantedId(plantedKind(s.id), myTag())) { blip('good'); openSpeaker(s.id) }
      return
    }
    case 'speakerGone':
      return put({ list: list.filter((s) => s.id !== m.id), rooms: rooms.filter((r) => r.id !== m.id), asks: asks.filter((a) => a.id !== m.id), view: view === m.id ? null : view })
    case 'speakerRoom':
      return put({ rooms: [...rooms.filter((r) => r.id !== m.room.id), m.room] })
    case 'speakerOut':
      return put({ rooms: rooms.filter((r) => r.id !== m.id) })
    case 'speakerAsk':
      if (get().blocked.includes(m.from)) return
      blip('ping')
      return put({ asks: [...asks.filter((a) => a.id !== m.id), { id: m.id, from: m.from, name: m.name, until: Date.now() + SPEAKER.askMs }].slice(-3) })
  }
}
export function answerSpeaker(a: Ask, ok: boolean) {
  put({ asks: st().asks.filter((x) => x !== a) })
  if (!ok) return
  tell({ do: 'join', id: a.id })
  openSpeaker(a.id)
}

export interface Aim { ry: number; up: number; size: number }
let aimed: { v: Aim; at: number } | null = null
let aiming: ReturnType<typeof setTimeout> | undefined
/** Turns, raises or resizes the picture of my projector: here at once, and for everybody a moment later, twice a second at most. */
export function aimProjector(v: Aim) {
  const id = plantedId('projector', myTag())
  aimed = { v, at: performance.now() }
  put({ list: st().list.map((s) => (s.id === id ? { ...s, ...v } : s)) })
  aiming ??= setTimeout(() => {
    aiming = undefined
    aimed!.at = performance.now()
    tell({ do: 'aim', kind: 'projector', ...aimed!.v })
  }, 550)
}

/** How far into its song or video it is, in seconds. */
export const secsIn = (s: Speaker) => (s.song ? Math.min(s.song.secs, Math.max(0, (s.held ?? serverNow() - s.at) / 1000)) : 0)
const placed = (s: Speaker, secs: number): Speaker => (s.held === undefined ? { ...s, at: serverNow() - secs * 1000 } : { ...s, held: secs * 1000 })
let sought: { id: string; song: number; to: number; at: number } | null = null
let seeking: ReturnType<typeof setTimeout> | undefined
/** Goes to `to` seconds into what my speaker or projector plays: here at once, and for everybody once I stop tapping. */
export function seekMine(kind: Planted, to: number) {
  const id = plantedId(kind, myTag())
  const s = myPlanted(kind)
  if (!s?.song) return
  to = Math.min(s.song.secs - 1, Math.max(0, to))
  const song = s.song.id
  sought = { id, song, to, at: performance.now() }
  put({ list: st().list.map((x) => (x.id === id ? placed(x, to) : x)) })
  clearTimeout(seeking)
  seeking = setTimeout(() => {
    const now = myPlanted(kind)
    // The next one may have begun meanwhile
    if (now?.song?.id !== song) return
    sought = { id, song, to: secsIn(now), at: performance.now() }
    tell({ do: 'seek', kind, to: sought.to })
  }, 350)
}

let last = 0
/** Sets my speaker or projector down in front of my feet, or moves it there. The server has the final word. */
export function plantMine(kind: Planted) {
  if (performance.now() - last < 1000) return
  last = performance.now()
  // On a floaty it goes on its place there
  if (kind === 'speaker' && myFloaty()) { floatSpeaker(true); return set({ hold: null }) }
  if (!speakerOk(me.pos.x, me.pos.z)) return toast(`No ${kind}s here. Plant it in ${SPEAKER_WHERE}.`)
  me.pose.kick = last
  // It faces the way I look again
  if (kind === 'projector') aimed = null
  tell({ do: 'plant', kind })
  if (get().hold === kind) set({ hold: null })
}

/** Where a speaker stands as seen from `x`: Ramhlun North goes round and round, so the nearest lap counts. */
export function speakerAt(s: Speaker, x: number): [number, number, number] {
  if (s.on !== undefined) {
    const c = get().crafts.find((k) => k.id === s.on)
    const slot = c && speakerSlot(c)
    if (slot) return onFloaty(c, slot)
  }
  if (!inside(RN, s.p[0], s.p[2], 1)) return s.p
  const laps = lapsTo(s.p[0], x)
  return [s.p[0] + laps * RN_LAP, s.p[1] - laps * RN_RISE, s.p[2]]
}
/** How loud I hear what a speaker plays, 0 to 1. Where speakers are not allowed, none is heard either. */
export function hearing(s: Speaker): number {
  if (!speakerOk(me.pos.x, me.pos.z)) return 0
  const [x, y, z] = speakerAt(s, me.pos.x)
  return speakerGain(Math.hypot(x - me.pos.x, y - me.pos.y, z - me.pos.z)) * (s.vol / 100)
}

/** How loud I hear a projector: through its owner's speaker beside it, or not at all. */
export function hearingFilm(p: Speaker): number {
  const s = soundOf(p, st().list)
  return s ? hearing(s) : 0
}

/** The label over a speaker or projector in reach. */
export function speakerOffers(offer: (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void) {
  const { list, rooms } = st()
  const tag = myTag()
  for (const s of list) {
    // The one on your own floaty is under On board
    if (s.on !== undefined && s.on === myFloaty()?.id) continue
    const [x, y, z] = speakerAt(s, me.pos.x)
    if (Math.abs(y - me.pos.y) > 3) continue
    const kind = plantedKind(s.id)
    const label = s.id === plantedId(kind, tag) ? `Your ${kind}` : rooms.some((r) => r.id === s.id) ? `Add a ${kind === 'speaker' ? 'track' : 'video'} to ${s.name}'s ${kind}` : `${s.name}'s ${kind}`
    offer(x, z, 2.4, `speaker${s.id}${label}`, label, () => openSpeaker(s.id), y + 1.7)
  }
}
