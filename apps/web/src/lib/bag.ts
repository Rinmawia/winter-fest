import { BAG, HIKE_BAG, ITEMS, type ItemId, RUAI_PLATE, WORK_ITEM, isWeapon } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { saveLocal } from './cookies.ts'
import { type State, get, set, toast, useStore } from './store.ts'

/**
 * The bag holds what you chose to carry, and the inventory shows everything you have (Rin, 2026-12-26).
 * New things go into the bag while there is room. The order is that of `items`, and `left` is what stays out.
 */
type Has = Pick<State, 'items' | 'left' | 'owned'>
/** Always with you and never in the way: weapons have their own slots, and these come and go by themselves. */
const loose = (i: ItemId) => i === 'sticks' || i === WORK_ITEM || i === RUAI_PLATE
export const bagSlots = (s: Pick<State, 'owned'>) => (s.owned.includes(HIKE_BAG) ? BAG.hiking : BAG.slots)
export function carried(s: Has): ItemId[] {
  let room = bagSlots(s)
  return s.items.filter((i) => !isWeapon(i) && (loose(i) || (!s.left.includes(i) && room-- > 0)))
}
/** How many slots are taken. */
export const bagFill = (s: Has) => carried(s).filter((i) => !loose(i)).length
export const canLeave = (i: ItemId) => !isWeapon(i) && !loose(i)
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
  if (item && canLeave(item) && !s.left.includes(item) && !carried(s).includes(item)) toast(`Your bag is full, so your ${ITEMS[item].name.toLowerCase()} went into the inventory on your phone.`)
})
