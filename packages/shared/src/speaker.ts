import { MUSIC } from './music.ts'
import type { ItemId } from './items.ts'
import { type Zone, zoneAt } from './world.ts'

/**
 * The Bluetooth speaker (Rin, 2026-12-26): its owner plants it on the ground, plays anything from YouTube on it
 * from the Speaker app, sets the volume, and can invite others to add songs to the queue. The server keeps
 * the queue and the clock (speakers.ts there), so everybody near it is at the same point of the same song.
 */
export const SPEAKER = {
  item: 'speaker' satisfies ItemId,
  /** Tracks waiting on one speaker, enough for a long playlist (Rin, 2026-12-28; it was 20), and how many of them one guest can have. The owner has no limit of their own. */
  queue: 100, each: 3,
  /** The longest video, for movies and long podcasts (Rin, 2026-12-28; it was 10 minutes). When YouTube does not say how long one is, a song plays for `guessSecs` and anything else for `longSecs`. */
  maxSecs: 6 * 3600, guessSecs: MUSIC.guessSecs, longSecs: 2 * 3600,
  /** People one owner can invite. */
  guests: 20,
  /** How loud a fresh one is, 0 to 100. */
  volume: 70,
  /** Heard in full up to `near` metres away and not at all from `far` on. */
  near: 5, far: 10,
  /** Two speakers stand at least this far apart, in metres. */
  apart: 8,
  /** Set down this far in front of the feet. */
  reach: 0.9,
  /** How long it stays after its owner left the fest. */
  keepMs: 3 * 60_000,
  /** After the game server restarted, its owner gets this long to be back. */
  backMs: 10 * 60_000,
  /** How long an invitation can be answered. */
  askMs: 60_000,
  /** A song begins this long after everybody hears about it. */
  leadMs: 1000,
} as const

/**
 * The projector (Rin, 2026-12-27): planted and shared like a speaker, it shows videos from YouTube in the air like a
 * hologram, movies included. It has no sound of its own: that comes out of its owner's Bluetooth speaker, standing near it.
 */
export const PROJECTOR = {
  item: 'projector' satisfies ItemId,
  maxSecs: 4 * 3600, guessSecs: 2 * 3600,
  /** Two projectors stand at least this far apart, so their pictures do not run into each other. */
  apart: 12,
  /** The owner's speaker has to stand within this of it, in metres. */
  link: 12,
  /** The picture in the air: its size, how far in front of the projector it hangs, and how high its lower edge is. */
  w: 4.8, h: 2.7, ahead: 2.6, up: 1.45,
  /** How far its owner can raise the lower edge (m), and how small and large the picture gets, 1 as above (Rin, 2026-12-27). */
  ups: [0.2, 6], sizes: [0.4, 2],
} as const

/** Both are planted, played and shared the same way, so they share their messages. A projector's id has a mark in front of its owner's tag. */
export type Planted = 'speaker' | 'projector'
export const plantedId = (kind: Planted, tag: string) => (kind === 'projector' ? `p:${tag}` : tag)
export const plantedKind = (id: string): Planted => (id.startsWith('p:') ? 'projector' : 'speaker')
/** The speaker a projector sounds from: its owner's own, planted close by. Not one that floats about on the river. */
export function soundOf(p: Speaker, all: Iterable<Speaker>): Speaker | null {
  for (const s of all) if (s.on === undefined && plantedId('projector', s.id) === p.id && Math.hypot(s.p[0] - p.p[0], s.p[1] - p.p[1], s.p[2] - p.p[2]) <= PROJECTOR.link) return s
  return null
}

/** Ngei Ngei Park, the carnival, the kawnchei (Ramhlun North), Sakawrhmuituai Tlang and the riverside. Nowhere at the fest itself. */
export const SPEAKER_ZONES: readonly Zone[] = ['park', 'carnival', 'ramhlun', 'tlang', 'river']
export const speakerOk = (x: number, z: number) => SPEAKER_ZONES.includes(zoneAt(x, z))
export const SPEAKER_WHERE = 'the park, the carnival, the kawnchei, Sakawrhmuituai Tlang or the riverside'

/** `by` is the tag of whoever added it, `name` what they were called. */
export interface SpeakerSong { id: number; vid: string; title: string; secs: number; by: string; name: string }
/** A planted speaker or projector, as everybody sees and hears it. `id` is its owner's tag, see plantedId. `ry` is the way its owner looked. A projector's `vol` is not used. */
export interface Speaker {
  id: string
  name: string
  p: [number, number, number]
  ry: number
  vol: number
  song: SpeakerSong | null
  /** When the song began, by the server's clock. */
  at: number
  /** How far into the song it was paused, in ms. */
  held?: number
  /** A projector's picture, once its owner changed it: the height of its lower edge, and its size. */
  up?: number
  size?: number
  /** A speaker on a floaty: which craft it is on. Then `p` is only where it was put there, and it goes where the floaty goes. */
  on?: number
}
/** What only its owner and guests see. */
export interface SpeakerRoom { id: string; queue: SpeakerSong[]; guests: { tag: string; name: string }[] }

/** `kind` says which of your own two is meant, the speaker when left out. */
export type SpeakerDo = { kind?: Planted } & (
  /** Set the speaker down in front of you, or move it there with its music. */
  | { do: 'plant' }
  /** Pack it up. An admin can do it to anybody's, by `id`. */
  | { do: 'pack'; id?: string }
  /** A video, or a playlist when `url` is a link to one without a video in it. */
  | { do: 'add'; id: string; url: string }
  /** Takes everything off the queue. What plays goes on. */
  | { do: 'clear' }
  | { do: 'remove'; id: string; song: number }
  | { do: 'skip' }
  | { do: 'pause'; on: boolean }
  /** On to `to` seconds into what is playing. */
  | { do: 'seek'; to: number }
  | { do: 'volume'; vol: number }
  /** Turns a projector to `ry`, in radians, and sets the height and size of its picture. */
  | { do: 'aim'; ry: number; up: number; size: number }
  | { do: 'invite'; to: string }
  /** Say yes to an invitation, and go again. */
  | { do: 'join'; id: string }
  | { do: 'leave'; id: string }
  /** The owner takes a guest off the list. */
  | { do: 'uninvite'; tag: string }
)
export type SpeakerMsg =
  /** One was planted, or something about it changed. */
  | { t: 'speaker'; s: Speaker }
  | { t: 'speakerGone'; id: string }
  | { t: 'speakerRoom'; room: SpeakerRoom }
  /** You are no longer one of its guests. */
  | { t: 'speakerOut'; id: string }
  | { t: 'speakerAsk'; id: string; from: string; name: string }

/** How loud a speaker is `d` metres away, 0 to 1, before its volume. */
export function speakerGain(d: number): number {
  const t = Math.min(1, Math.max(0, (d - SPEAKER.near) / (SPEAKER.far - SPEAKER.near)))
  return (1 - t) ** 2
}
