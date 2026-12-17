import type { AvatarLook } from './avatar.ts'
import type { Entry } from './crowd.ts'
import type { PackId, ShopMode, TopUp } from './coins.ts'
import type { GameId, TierId } from './constants.ts'
import type { ItemId } from './items.ts'
import type { StallInfo } from './stalls.ts'
import type { Stage } from './stage.ts'
import type { War } from './war.ts'

/** Sent with every position. Emotes travel as an animation, so late joiners see them too. */
export const Anim = { idle: 0, walk: 1, jump: 2, wave: 3, dance: 4, cheer: 5, sit: 6, ride: 7, sip: 8 } as const
export type AnimCode = (typeof Anim)[keyof typeof Anim]

/** Last code a client may send; keep in step with Anim. */
export const ANIM_MAX = Anim.sip

/** What the avatar does with its phone, as one number: a hand position (0 to 3) plus 4 while the flash is on. */
export const PhoneBit = { away: 0, look: 1, shoot: 2, selfie: 3, light: 4 } as const

/** x, y, z, heading, animation */
export type Pos = [number, number, number, number, number]
/** `n` is the player's number while they are here. Positions and throws use it in place of the id. */
export interface PlayerInfo { n: number; id: string; name: string; look: AvatarLook; hold: ItemId | null; phone: number }
/** A thrown snowball, or a gel ball and the blaster it came from. */
export interface Shot { n: number; p: [number, number, number]; v: [number, number, number]; gel: ItemId | null }
export type LinkKind = 'carry' | 'hands'
/** The follower's position is derived from the leader's on every client. */
export interface Link { kind: LinkKind; leader: string; follower: string }

export interface Wish { id: number; name: string; text: string; color: string }
export interface Score { name: string; score: number }
export type Scores = Record<GameId, Score[]>
export interface SnapMeta { id: number; from: string; caption: string; everyone: boolean; ts: number
  /** Only on your own snaps: how many people opened it, and who it went to. */
  mine?: { views: number; to: string; replies: SnapReply[] }
}
/** An answer to a snap, seen only by the person who posted it. `pid` is who wrote it, while they are here. */
export interface SnapReply { id: number; from: string; text: string; ts: number; pid?: string }
export interface SuperChat { id: number; name: string; text: string; tier: TierId; startAt: number; seconds: number }

/** Goes up when older pages can no longer talk to the server. They are asked to reload. */
export const PROTOCOL = 3

export type CoinKind = 'buy' | 'super' | 'superBack' | 'refund' | 'admin' | 'signup' | 'daily' | 'record' | 'item' | 'war'
/** `claim` in the welcome is this wallet's private name. A sign-up carries it, so the email can be opened on another device. */
export interface Account { id: string; email: string }
export interface PayTo { id: string; payee: string; phone: string }

/** Positions and throws are not in here: they are binary, see crowd.ts. */
export type ClientMsg =
  /** `auth` is the access token of a signed-in player. `known` is the account this browser already took its avatar from. */
  | { t: 'hello'; v: number; token: string; name: string; look: AvatarLook; p: Pos; items?: ItemId[]; auth?: string; known?: string }
  /** What is in the bag, so it is there on another device too. */
  | { t: 'bag'; items: ItemId[] }
  | { t: 'daily' }
  /** A toy, or a piece to wear as slot.piece. */
  | { t: 'unlock'; item: string }
  | { t: 'topup'; pack: PackId }
  | { t: 'look'; name: string; look: AvatarLook }
  | { t: 'hold'; item: ItemId | null; phone: number }
  | { t: 'give'; to: string; item: ItemId }
  /** Answer to an offer. `has` means it was turned down only because they own one. */
  | { t: 'take'; from: string; ok: boolean; has?: boolean }
  /** To one person, to people nearby, or to everyone. */
  | { t: 'chat'; text: string; to?: string; near?: boolean }
  | { t: 'ask'; kind: LinkKind; to: string }
  | { t: 'answer'; from: string; ok: boolean }
  | { t: 'unlink' }
  /** In line for a match, or out of it. */
  | { t: 'war'; on: boolean }
  /** My gel landed on this player in a match. */
  | { t: 'warHit'; to: string }
  | { t: 'wish'; text: string; color: string }
  | { t: 'gameStart'; game: GameId }
  | { t: 'score'; game: GameId; score: number }
  | { t: 'snap'; img: string; caption: string; to: 'all' | string[] }
  | { t: 'snapGet'; id: number }
  | { t: 'snapReply'; id: number; text: string }
  | { t: 'super'; text: string; tier: TierId }
  | { t: 'buy'; pack: PackId }
  | { t: 'paid'; order: string; payment: string; sig: string }

export type ServerMsg =
  | { t: 'welcome'; id: string; now: number; players: Entry[]; links: Link[]; wishes: Wish[]; scores: Scores; snaps: SnapMeta[]; supers: SuperChat[]; stalls: StallInfo[]; stream: string | null; stage: Stage | null; coins: number; wallet: string; shop: ShopMode
      account: Account | null; claim: string; items: ItemId[]; owned: string[]; daily: boolean; topups: TopUp[]; payTo: PayTo | null; war: War }
  | { t: 'full' }
  /** Everything that happened for everyone since the last one. */
  | { t: 'b'; m: ServerMsg[] }
  | { t: 'join'; p: Entry }
  /** `look` is packed, see packLook. */
  | { t: 'look'; id: string; name: string; look: string }
  | { t: 'leave'; id: string }
  | { t: 'hold'; id: string; item: ItemId | null; phone: number }
  | { t: 'offer'; from: string; item: ItemId }
  | { t: 'gave'; to: string; item: ItemId }
  | { t: 'chat'; id: string; name: string; text: string; near?: boolean; to?: string; toName?: string }
  | { t: 'ask'; from: string; kind: LinkKind }
  | { t: 'link'; link: Link }
  | { t: 'unlink'; follower: string }
  | { t: 'wish'; wish: Wish }
  | { t: 'unwish'; id: number }
  | { t: 'scores'; game: GameId; top: Score[] }
  | { t: 'snap'; snap: SnapMeta }
  | { t: 'unsnap'; id: number }
  | { t: 'snapViews'; id: number; views: number }
  /** Someone answered your snap. */
  | { t: 'snapReply'; id: number; reply: SnapReply }
  | { t: 'snapImg'; id: number; img: string | null }
  | { t: 'super'; sc: SuperChat }
  | { t: 'unsuper'; id: number }
  /** New balance. `added` is set when a purchase lands, `payment` is its Razorpay id. */
  | { t: 'coins'; coins: number; added?: number; payment?: string; why?: CoinKind }
  | { t: 'owned'; items: string[] }
  | { t: 'topups'; topups: TopUp[]; daily: boolean }
  | { t: 'order'; order: string; key: string; paise: number; coins: number }
  | { t: 'buyFailed' }
  /** A video an admin picked, or null to go back to the channel. */
  | { t: 'stream'; id: string | null }
  | { t: 'stage'; stage: Stage }
  | { t: 'stalls'; stalls: StallInfo[] }
  /** A moderator sent you out. */
  | { t: 'removed'; banned: boolean }
  | { t: 'announce'; text: string }
  | { t: 'war'; war: War }
  /** Sent to the two people it is about. `left` is the health of `to`. */
  | { t: 'warHit'; to: string; by: string; left: number }
  | { t: 'notice'; text: string }
