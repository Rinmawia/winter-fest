import { MUSIC } from './music.ts'
import type { ItemId } from './items.ts'
import { type Zone, zoneAt } from './world.ts'

/**
 * The Bluetooth speaker (Rin, 2026-12-26): its owner plants it on the ground, plays songs from YouTube on it
 * from the Speaker app, sets the volume, and can invite others to add songs to the queue. The server keeps
 * the queue and the clock (speakers.ts there), so everybody near it is at the same point of the same song.
 */
export const SPEAKER = {
  item: 'speaker' satisfies ItemId,
  /** Songs waiting on one speaker, and how many of them one guest can have. The owner has no limit of their own. */
  queue: 20, each: 3,
  /** The longest song, and how long one plays when YouTube does not say how long it is. */
  maxSecs: MUSIC.maxSecs, guessSecs: MUSIC.guessSecs,
  /** People one owner can invite. */
  guests: 20,
  /** How loud a fresh one is, 0 to 100. */
  volume: 70,
  /** Heard in full up to `near` metres away and not at all from `far` on. */
  near: 4, far: 32,
  /** Two speakers stand at least this far apart, in metres. */
  apart: 8,
  /** Set down this far in front of the feet. */
  reach: 0.9,
  /** How long it stays after its owner left the fest. */
  keepMs: 3 * 60_000,
  /** How long an invitation can be answered. */
  askMs: 60_000,
  /** A song begins this long after everybody hears about it. */
  leadMs: 1000,
} as const

/** Ngei Ngei Park, the carnival, the kawnchei (Ramhlun North) and Sakawrhmuituai Tlang. Nowhere at the fest itself. */
export const SPEAKER_ZONES: readonly Zone[] = ['park', 'carnival', 'ramhlun', 'tlang']
export const speakerOk = (x: number, z: number) => SPEAKER_ZONES.includes(zoneAt(x, z))
export const SPEAKER_WHERE = 'the park, the carnival, the kawnchei or Sakawrhmuituai Tlang'

/** `by` is the tag of whoever added it, `name` what they were called. */
export interface SpeakerSong { id: number; vid: string; title: string; secs: number; by: string; name: string }
/** A planted speaker, as everybody sees and hears it. `id` is its owner's tag. */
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
}
/** What only its owner and guests see. */
export interface SpeakerRoom { id: string; queue: SpeakerSong[]; guests: { tag: string; name: string }[] }

export type SpeakerDo =
  /** Set the speaker down in front of you, or move it there with its music. */
  | { do: 'plant' }
  /** Pack it up. An admin can do it to anybody's, by `id`. */
  | { do: 'pack'; id?: string }
  | { do: 'add'; id: string; url: string }
  | { do: 'remove'; id: string; song: number }
  | { do: 'skip' }
  | { do: 'pause'; on: boolean }
  | { do: 'volume'; vol: number }
  | { do: 'invite'; to: string }
  /** Say yes to an invitation, and go again. */
  | { do: 'join'; id: string }
  | { do: 'leave'; id: string }
  /** The owner takes a guest off the list. */
  | { do: 'uninvite'; tag: string }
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
