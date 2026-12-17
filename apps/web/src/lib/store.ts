import {
  type GameId, type ItemId, type Link, type LinkKind, type PlayerInfo, STARTER_ITEMS, type Scores, type ShopMode, type SnapMeta, type StallInfo, type SuperChat, type Wish, type Zone, isItem, type Stage,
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
  /** Hand something over: one of the two is known, the other gets picked. */
  | { k: 'give'; to?: string; item?: ItemId }
  | { k: 'arcade'; game: GameId }
export type PhoneApp = 'home' | 'bag' | 'poses' | 'shop' | 'admin' | 'snaps' | 'camera' | 'edit' | 'messages' | 'map' | 'settings'
export type Quality = 'low' | 'high'

/** What pressing E (or the action button) would do right now. */
export interface Prompt { label: string; run: () => void; key: string }

interface State {
  phase: 'create' | 'play'
  conn: 'connecting' | 'online' | 'offline' | 'full' | 'removed' | 'banned'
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
  offers: { from: string; item: ItemId; until: number }[]
  asks: { from: string; kind: LinkKind; until: number }[]
  wishes: Wish[]
  scores: Scores
  snaps: SnapMeta[]
  seenSnaps: number[]
  snapImgs: Record<number, string | null>
  supers: SuperChat[]
  stalls: StallInfo[]
  /** A message from the organisers. */
  announce: { key: number; text: string } | null
  coins: number
  /** Short id support can look a wallet up by. */
  wallet: string
  shop: ShopMode
  buying: 'opening' | 'confirming' | null
  receipt: { coins: number; payment?: string } | null
  /** A video an admin picked. Without one the stage follows the YouTube channel. */
  stream: string | null
  stage: Stage | null
  streamState: 'loading' | 'playing' | 'error'
  needsTap: boolean
  modal: Modal | null
  phone: PhoneApp | null
  selfie: boolean
  /** Phone flash. */
  light: boolean
  bag: boolean
  items: ItemId[]
  hold: ItemId | null
  /** Looking through the blaster's scope instead of over the shoulder. */
  scope: boolean
  /** Phone app to open once inside, from a link such as /business or a sign-up email. */
  wants: PhoneApp | null
  following: string | null
  prompt: Prompt | null
  zone: Zone
  toasts: { key: number; text: string }[]
  /** Gel on your own screen. */
  splats: { key: number; x: number; y: number; size: number; color: string }[]
  volume: number
  quality: Quality
  touch: boolean
  blocked: string[]
}

const touch = matchMedia('(pointer: coarse)').matches
const items = loadLocal<unknown[]>('items', STARTER_ITEMS).filter(isItem)

function linked(): PhoneApp | null {
  const open = new URLSearchParams(location.search).get('open')
  // Email links land here with the sign-in in the hash, which Supabase reads by itself
  const to = open === 'admin' ? 'admin' : open === 'shop' || /access_token=|error_description=/.test(location.hash) ? 'shop' : null
  // main.tsx still has to move a www link over, with this in it
  if (open && !location.hostname.startsWith('www.')) history.replaceState(null, '', location.pathname + location.hash)
  return to
}

export const useStore = create<State>(() => ({
  phase: 'create', conn: 'connecting', me: null, myId: '', players: {}, links: [], lines: [], bubbles: {}, unreadDm: 0, chatOpen: !touch, chatTo: null, asks: [], offers: [],
  wishes: [], scores: { gifts: [], sled: [], stack: [] }, snaps: [], seenSnaps: loadLocal('seen', []), snapImgs: {}, supers: [], stalls: [], announce: null, coins: 0, wallet: '', shop: 'off', buying: null, receipt: null, stream: null, stage: null, streamState: 'loading', needsTap: false,
  modal: null, phone: null, selfie: false, light: false, bag: false, items: items.length ? items : STARTER_ITEMS, hold: null, scope: false, wants: linked(), following: null, prompt: null, zone: 'plaza', toasts: [], splats: [],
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
export function announce(text: string) {
  const k = nextKey()
  set({ announce: { key: k, text } })
  setTimeout(() => set((s) => (s.announce?.key === k ? { announce: null } : {})), 12_000)
}
export const GEL_COLORS = ['#5ff0b0', '#38a3ff', '#ff5dc8']
/** Near the edges, so you can still see who is shooting. */
export function splat(color: string) {
  const k = nextKey()
  const a = Math.random() * Math.PI * 2
  set((s) => ({ splats: [...s.splats, { key: k, x: 50 + Math.cos(a) * 44, y: 50 + Math.sin(a) * 42, size: 90 + Math.random() * 110, color }].slice(-7) }))
  setTimeout(() => set((s) => ({ splats: s.splats.filter((x) => x.key !== k) })), 1800)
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
export function dropItem(item: ItemId) {
  set((s) => ({ items: s.items.filter((i) => i !== item), hold: s.hold === item ? null : s.hold }))
  saveLocal('items', get().items)
}
/** True while the keyboard and joystick should not move the avatar. You can walk with the phone out. */
export const uiBusy = () => {
  const s = get()
  return s.modal !== null || s.phase !== 'play' || s.phone === 'edit'
}
