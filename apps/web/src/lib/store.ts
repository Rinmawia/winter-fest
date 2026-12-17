import {
  type GameId, type ItemId, type Link, type LinkKind, type PlayerInfo, STARTER_ITEMS, type Scores, type ShopMode, type SnapMeta, type SuperChat, type Wish, type Zone, isItem,
} from '@winter-fest/shared'
import { create } from 'zustand'
import { type Character, loadLocal, saveLocal } from './cookies.ts'

export interface ChatLine { key: number; id: string; name: string; text: string; to?: string; toName?: string; system?: boolean }
export type Modal =
  | { k: 'player'; id: string }
  | { k: 'stall'; n: number }
  | { k: 'wish' }
  | { k: 'super' }
  | { k: 'coins' }
  | { k: 'arcade'; game: GameId }
export type PhoneApp = 'home' | 'snaps' | 'camera' | 'messages' | 'map' | 'settings'
export type Quality = 'low' | 'high'

/** What pressing E (or the action button) would do right now. */
export interface Prompt { label: string; run: () => void; key: string }

interface State {
  phase: 'create' | 'play'
  conn: 'connecting' | 'online' | 'offline' | 'full'
  me: Character | null
  myId: string
  players: Record<string, PlayerInfo>
  links: Link[]
  lines: ChatLine[]
  bubbles: Record<string, { text: string; until: number }>
  unreadDm: number
  chatOpen: boolean
  /** Player id the chat box is whispering to; null is global. */
  chatTo: string | null
  asks: { from: string; kind: LinkKind; until: number }[]
  wishes: Wish[]
  scores: Scores
  snaps: SnapMeta[]
  seenSnaps: number[]
  snapImgs: Record<number, string | null>
  supers: SuperChat[]
  coins: number
  /** Short id support can look a wallet up by. */
  wallet: string
  shop: ShopMode
  buying: 'opening' | 'confirming' | null
  receipt: { coins: number; payment?: string } | null
  stream: string | null
  streamState: 'loading' | 'playing' | 'error'
  needsTap: boolean
  modal: Modal | null
  phone: PhoneApp | null
  bag: boolean
  items: ItemId[]
  hold: ItemId | null
  following: string | null
  prompt: Prompt | null
  zone: Zone
  toasts: { key: number; text: string }[]
  volume: number
  quality: Quality
  touch: boolean
  blocked: string[]
}

const touch = matchMedia('(pointer: coarse)').matches
const items = loadLocal<unknown[]>('items', STARTER_ITEMS).filter(isItem)

export const useStore = create<State>(() => ({
  phase: 'create', conn: 'connecting', me: null, myId: '', players: {}, links: [], lines: [], bubbles: {}, unreadDm: 0, chatOpen: !touch, chatTo: null, asks: [],
  wishes: [], scores: { gifts: [], sled: [], stack: [] }, snaps: [], seenSnaps: loadLocal('seen', []), snapImgs: {}, supers: [], coins: 0, wallet: '', shop: 'off', buying: null, receipt: null, stream: null, streamState: 'loading', needsTap: false,
  modal: null, phone: null, bag: false, items: items.length ? items : STARTER_ITEMS, hold: null, following: null, prompt: null, zone: 'plaza', toasts: [],
  volume: loadLocal('volume', 80), quality: loadLocal<Quality>('quality', touch ? 'low' : 'high'), touch, blocked: [],
}))

export const get = useStore.getState
export const set = useStore.setState

let key = 0
export const nextKey = () => ++key

export function toast(text: string) {
  const k = nextKey()
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text), { key: k, text }].slice(-3) }))
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.key !== k) })), 4200)
}
export function addLine(l: Omit<ChatLine, 'key'>) {
  set((s) => ({ lines: [...s.lines, { ...l, key: nextKey() }].slice(-150) }))
}
export function collect(item: ItemId): boolean {
  if (get().items.includes(item)) return false
  set((s) => ({ items: [...s.items, item] }))
  saveLocal('items', get().items)
  return true
}
/** True while the keyboard and joysticks should not move the avatar. */
export const uiBusy = () => {
  const s = get()
  return s.modal !== null || s.phase !== 'play' || (s.phone !== null && s.phone !== 'camera')
}
