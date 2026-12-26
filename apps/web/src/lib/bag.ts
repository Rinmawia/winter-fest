import { BAG, HIKE_BAG, ITEMS, ITEM_PRICE, type ItemId, RUAI_PLATE, WORK_ITEM, isStock, isWeapon } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { saveLocal } from './cookies.ts'
import { type State, get, set, toast, useStore } from './store.ts'

/**
 * The bag holds what you chose to carry, and the inventory shows everything you have (Rin, 2026-12-26).
 * When it cannot hold everything, what was bought for good goes in first, then what was bought to use up, then what was
 * found, so that nobody misses their speaker. The order is that of `items`, and `left` is what stays out.
 */
type Has = Pick<State, 'items' | 'left' | 'owned'>
/** Always with you and never in the way: weapons have their own slots, and these come and go by themselves. */
const loose = (i: ItemId) => i === 'sticks' || i === WORK_ITEM || i === RUAI_PLATE
export const bagSlots = (s: Pick<State, 'owned'>) => (s.owned.includes(HIKE_BAG) ? BAG.hiking : BAG.slots)
export function carried(s: Has): ItemId[] {
  const wanted = s.items.filter((i) => canLeave(i) && !s.left.includes(i))
  const packed = new Set(wanted.map((i, at) => ({ i, at, rank: ITEM_PRICE[i] ? 0 : isStock(i) ? 1 : 2 })).sort((a, b) => a.rank - b.rank || a.at - b.at).slice(0, bagSlots(s)).map((x) => x.i))
  return s.items.filter((i) => !isWeapon(i) && (loose(i) || packed.has(i)))
}
/** How many slots are taken. */
export const bagFill = (s: Has) => carried(s).filter((i) => !loose(i)).length
export const canLeave = (i: ItemId) => !isWeapon(i) && !loose(i)
/** How many things are only in the inventory. */
export const outside = (s: Has) => s.items.filter(canLeave).length - bagFill(s)
/** Into the bag, or out of it and only in the inventory from then on. */
export function pack(item: ItemId, on: boolean) {
  const s = get()
  const now = carried(s)
  if (now.includes(item) === on) return
  if (on && bagFill(s) >= bagSlots(s)) return toast(`Your bag is full. Take something out first${s.owned.includes(HIKE_BAG) ? '' : ', or get a hiking bag at the Store'}.`)
  const keep = on ? [...now, item] : now.filter((i) => i !== item)
  // All else that did not fit stays out too, or it would slip into the free slot
  const left = [...new Set([...s.left.filter((i) => i !== item), ...s.items.filter((i) => canLeave(i) && !keep.includes(i))])]
  set({ left, ...(!on && s.hold === item && { hold: null }) })
  saveLocal('left', left)
  blip('tap')
}
useStore.subscribe((s, was) => {
  // One new thing at a time: more than that is the whole list coming in after a login
  if (s.items === was.items || s.phase !== 'play' || s.items.length !== was.items.length + 1) return
  const item = s.items.find((i) => !was.items.includes(i))
  if (!item || !canLeave(item) || s.left.includes(item)) return
  // Either the new thing itself, or what made room for it
  const now = carried(s)
  const out = now.includes(item) ? carried(was).find((i) => !now.includes(i)) : item
  if (out) toast(`Your bag is full, so your ${ITEMS[out].name.toLowerCase()} went into the inventory on your phone.`)
})
