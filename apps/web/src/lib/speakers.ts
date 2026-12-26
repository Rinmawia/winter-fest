import { RN, RN_LAP, RN_RISE, SPEAKER, SPEAKER_WHERE, type Speaker, type SpeakerDo, type SpeakerMsg, type SpeakerRoom, inside, lapsTo, speakerGain, speakerOk } from '@winter-fest/shared'
import { create } from 'zustand'
import { blip } from './audio.ts'
import { loadLocal, saveLocal } from './cookies.ts'
import { send } from './net.ts'
import { me } from './runtime.ts'
import { get, set, toast } from './store.ts'

/** Planted Bluetooth speakers as this page knows them. The server keeps them, see speakers.ts there; stallMusic.ts plays them. */
interface Ask { id: string; from: string; name: string; until: number }
interface State {
  list: Speaker[]
  /** Queues of my own speaker and of those I was invited to. */
  rooms: SpeakerRoom[]
  asks: Ask[]
  /** The one I hear right now. */
  hear: string | null
  /** The browser holds its sound back until a tap on the video. */
  blocked: boolean
  /** I turned everybody's speakers off for myself. */
  off: boolean
  /** The one open in the app, when it was picked there or out in the world. */
  view: string | null
}
export const useSpeakers = create<State>(() => ({ list: [], rooms: [], asks: [], hear: null, blocked: false, off: loadLocal('speakersOff', false), view: null }))
const st = useSpeakers.getState
const put = useSpeakers.setState

export const myTag = () => get().players[get().myId]?.tag ?? ''
export const mySpeaker = () => st().list.find((s) => s.id === myTag())
export const tell = (m: SpeakerDo) => send({ t: 'speaker', ...m })
export const openSpeaker = (id: string | null) => { put({ view: id }); set({ phone: 'speaker', bag: false, modal: null }) }
export function speakersOff(off: boolean) {
  saveLocal('speakersOff', off)
  put({ off })
}

export function speakerWelcome(list: Speaker[], rooms: SpeakerRoom[]) { put({ list, rooms, asks: [] }) }
export function gotSpeaker(m: SpeakerMsg) {
  const { list, rooms, asks, view } = st()
  switch (m.t) {
    case 'speaker': {
      const had = list.some((s) => s.id === m.s.id)
      put({ list: had ? list.map((s) => (s.id === m.s.id ? m.s : s)) : [...list, m.s] })
      // Just planted: on to picking the music
      if (!had && m.s.id === myTag()) { blip('good'); openSpeaker(m.s.id) }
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

let last = 0
/** Sets my speaker down in front of my feet, or moves it there. The server has the final word. */
export function plantSpeaker() {
  if (performance.now() - last < 1000) return
  last = performance.now()
  if (!speakerOk(me.pos.x, me.pos.z)) return toast(`No speakers here. Plant it in ${SPEAKER_WHERE}.`)
  me.pose.kick = last
  tell({ do: 'plant' })
  if (get().hold === SPEAKER.item) set({ hold: null })
}

/** Where a speaker stands as seen from `x`: Ramhlun North goes round and round, so the nearest lap counts. */
export function speakerAt(s: Speaker, x: number): [number, number, number] {
  if (!inside(RN, s.p[0], s.p[2], 1)) return s.p
  const laps = lapsTo(s.p[0], x)
  return [s.p[0] + laps * RN_LAP, s.p[1] - laps * RN_RISE, s.p[2]]
}
/** How loud I hear it, 0 to 1. Where speakers are not allowed, none is heard either. */
export function hearing(s: Speaker): number {
  if (!s.song || !speakerOk(me.pos.x, me.pos.z)) return 0
  const [x, y, z] = speakerAt(s, me.pos.x)
  return speakerGain(Math.hypot(x - me.pos.x, y - me.pos.y, z - me.pos.z)) * (s.vol / 100)
}

/** The label over a speaker in reach. */
export function speakerOffers(offer: (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void) {
  const { list, rooms } = st()
  const tag = myTag()
  for (const s of list) {
    const [x, y, z] = speakerAt(s, me.pos.x)
    if (Math.abs(y - me.pos.y) > 3) continue
    const label = s.id === tag ? 'Your speaker' : rooms.some((r) => r.id === s.id) ? `Add a song to ${s.name}'s speaker` : `${s.name}'s speaker`
    offer(x, z, 2.4, `speaker${s.id}${label}`, label, () => openSpeaker(s.id), y + 1.7)
  }
}
