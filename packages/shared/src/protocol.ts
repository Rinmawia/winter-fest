import type { AvatarLook } from './avatar.ts'
import type { PackId, ShopMode } from './coins.ts'
import type { GameId, TierId } from './constants.ts'
import type { ItemId } from './items.ts'

/** Sent with every position. Emotes travel as an animation, so late joiners see them too. */
export const Anim = { idle: 0, walk: 1, jump: 2, wave: 3, dance: 4, cheer: 5, sit: 6 } as const
export type AnimCode = (typeof Anim)[keyof typeof Anim]

/** x, y, z, heading, animation */
export type Pos = [number, number, number, number, number]
export interface PlayerInfo { id: string; name: string; look: AvatarLook; hold: ItemId | null }
export type LinkKind = 'carry' | 'hands'
/** The follower's position is derived from the leader's on every client. */
export interface Link { kind: LinkKind; leader: string; follower: string }

export interface Wish { id: number; name: string; text: string; color: string }
export interface Score { name: string; score: number }
export type Scores = Record<GameId, Score[]>
export interface SnapMeta { id: number; from: string; caption: string; everyone: boolean; ts: number }
export interface SuperChat { id: number; name: string; text: string; tier: TierId; startAt: number; seconds: number }

export type ClientMsg =
  | { t: 'hello'; token: string; name: string; look: AvatarLook; p: Pos }
  | { t: 'm'; p: Pos }
  | { t: 'look'; name: string; look: AvatarLook }
  | { t: 'hold'; item: ItemId | null }
  | { t: 'throw'; p: [number, number, number]; v: [number, number, number] }
  | { t: 'chat'; text: string; to?: string }
  | { t: 'ask'; kind: LinkKind; to: string }
  | { t: 'answer'; from: string; ok: boolean }
  | { t: 'unlink' }
  | { t: 'wish'; text: string; color: string }
  | { t: 'gameStart'; game: GameId }
  | { t: 'score'; game: GameId; score: number }
  | { t: 'snap'; img: string; caption: string; to: 'all' | string[] }
  | { t: 'snapGet'; id: number }
  | { t: 'super'; text: string; tier: TierId }
  | { t: 'buy'; pack: PackId }
  | { t: 'paid'; order: string; payment: string; sig: string }

export type ServerMsg =
  | { t: 'welcome'; id: string; now: number; players: (PlayerInfo & { p: Pos })[]; links: Link[]; wishes: Wish[]; scores: Scores; snaps: SnapMeta[]; supers: SuperChat[]; stream: string | null; coins: number; wallet: string; shop: ShopMode }
  | { t: 'full' }
  | { t: 'join'; player: PlayerInfo & { p: Pos } }
  | { t: 'look'; id: string; name: string; look: AvatarLook }
  | { t: 'leave'; id: string }
  | { t: 's'; p: [string, ...Pos][] }
  | { t: 'hold'; id: string; item: ItemId | null }
  | { t: 'throw'; id: string; p: [number, number, number]; v: [number, number, number] }
  | { t: 'chat'; id: string; name: string; text: string; to?: string; toName?: string }
  | { t: 'ask'; from: string; kind: LinkKind }
  | { t: 'link'; link: Link }
  | { t: 'unlink'; follower: string }
  | { t: 'wish'; wish: Wish }
  | { t: 'unwish'; id: number }
  | { t: 'scores'; game: GameId; top: Score[] }
  | { t: 'snap'; snap: SnapMeta }
  | { t: 'snapImg'; id: number; img: string | null }
  | { t: 'super'; sc: SuperChat }
  | { t: 'unsuper'; id: number }
  /** New balance. `added` is set when a purchase lands, `payment` is its Razorpay id. */
  | { t: 'coins'; coins: number; added?: number; payment?: string }
  | { t: 'order'; order: string; key: string; paise: number; coins: number }
  | { t: 'buyFailed' }
  | { t: 'stream'; id: string }
  | { t: 'notice'; text: string }
