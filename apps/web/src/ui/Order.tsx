import { SLEEPERS, TENTS, isTent, FLOWERS, isFlower, HIKE_BAG, CAFE_ITEMS, CAMP_ITEMS, RIVER_ITEMS, isRiverItem, type Dish, FIREWORK, FREE_ITEMS, ITEM_PRICE, type ItemId, JOBS, LEGENDS_BY_PRICE, PAID_EMOTES, PETS, PET_IDS, type PaidEmote, type PetKind, STORE_STOCK, attachmentOf, dishesCost, emoteKey, fareFor, goodPrice, isItem, isOnce, isStock, isWeapon, legendKey, metresOn, nameOf, petKey, petOf, pickupOf, pieceOf, wayTo } from '@winter-fest/shared'
import { useMemo, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { hasTent } from '../lib/camp.ts'
import { send } from '../lib/net.ts'
import { type StoreTab, set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'
import { ThingIcon } from './Inventory.tsx'
import { Coins, ZoneNote, menu, metres, useHere, useMeet } from './Jobs.tsx'
import { GEAR, GROUPS, PAID } from './Shops.tsx'

/** The Store's shelves, what one needs up on the hill first. */
const AISLES: { id: StoreTab; name: string; goods: readonly string[] }[] = [
  { id: 'camping', name: 'Camping', goods: [...CAMP_ITEMS, HIKE_BAG] },
  { id: 'river', name: 'Riverside', goods: RIVER_ITEMS },
  { id: 'fun', name: 'Rides & fun', goods: [...STORE_STOCK.filter((i) => !(CAMP_ITEMS as readonly string[]).includes(i) && !isRiverItem(i) && !isFlower(i)), 'cityBike', 'miniCar', 'car', 'sedan', 'convertible', 'suv', ...GEAR] },
  { id: 'flowers', name: 'Flowers', goods: FLOWERS },
  { id: 'free', name: 'Free', goods: FREE_ITEMS },
  { id: 'clothes', name: 'Clothes', goods: GROUPS.flatMap((g) => PAID.filter((p) => g.slots.includes(p.slot)).map((p) => p.key)) },
  { id: 'weapons', name: 'Weapons', goods: [...(Object.keys(ITEM_PRICE) as ItemId[]).filter(isWeapon), 'att.laser', 'att.suppressor', 'att.mag1', 'att.mag2', 'att.mag3'] },
  { id: 'skins', name: 'Skins', goods: LEGENDS_BY_PRICE.map((id) => legendKey(id)) },
  { id: 'emotes', name: 'Emotes', goods: (Object.keys(PAID_EMOTES) as PaidEmote[]).map(emoteKey) },
  { id: 'pets', name: 'Pets', goods: PET_IDS.filter((id) => (PETS[id] as PetKind).price).map((id) => petKey(id)) },
]
const ALL = [...new Set(AISLES.flatMap((a) => a.goods))]
/** The tents you have, as one text so that nothing is drawn again while it stays the same. */
const useTents = () => useStore((s) => SLEEPERS.map((n) => TENTS[n].item).filter((i) => hasTent(i)(s)).join())
/** The order as it is now, without what became yours since it was put in. */
function useCart(): Dish[] {
  const cart = useStore((s) => s.cart)
  const owned = useStore((s) => s.owned)
  const tents = useTents()
  return useMemo(() => Object.entries(cart).flatMap(([item, n]): Dish[] => (n > 0 && goodPrice(item) !== null && !owned.includes(item) && !tents.split(',').includes(item) ? [{ item, n }] : [])), [cart, owned, tents])
}
const put = (item: string, d: number) => { set((s) => ({ cart: { ...s.cart, [item]: Math.max(0, (s.cart[item] ?? 0) + d) } })); blip('tap') }

function Pic({ item }: { item: string }) {
  if (isItem(item) || petOf(item) || pieceOf(item)) return <ThingIcon k={item} size={40} />
  return <span className="good-pic"><Icon n={attachmentOf(item) ? 'scope' : item.startsWith('emote.') ? 'smile' : 'hanger'} size={22} /></span>
}
/** Things to put in the order, one row each. */
function Goods({ list }: { list: readonly string[] }) {
  const cart = useCart()
  const stock = useStore((s) => s.stock)
  const owned = useStore((s) => s.owned)
  const items = useStore((s) => s.items)
  const tents = useTents().split(',')
  const count = cart.reduce((n, d) => n + d.n, 0)
  const mag = ['att.mag1', 'att.mag2', 'att.mag3'].find((k) => !owned.includes(k))
  return (
    <ul className="guns menu-list">
      {list.map((item) => {
        const n = cart.find((d) => d.item === item)?.n ?? 0
        const price = goodPrice(item)!
        const have = isTent(item) ? tents.includes(item) : isOnce(item) && (price ? owned.includes(item) : items.includes(item as ItemId))
        // Bigger magazines go up a level at a time
        const early = item.startsWith('att.mag') && !have && item !== mag
        const no = early || count >= JOBS.portions || (isStock(item) && !isTent(item) ? n + stock[item] >= FIREWORK.most : n > 0)
        return (
          <li key={item} className={n ? 'picked' : undefined}>
            <Pic item={item} />
            <div><b>{nameOf(item)}</b>{price ? <Coins n={price} /> : <small>Free</small>}</div>
            {have ? <span className="have"><Icon n="check" size={16} />Yours</span> : <span className="job-count">
              {n > 0 && <><button className="btn icon" aria-label={`One ${nameOf(item)} less`} onClick={() => put(item, -1)}>−</button><b>{n}</b></>}
              <button className="btn icon" aria-label={early ? `${nameOf(item)}, after the one before it` : `Add ${nameOf(item)}`} disabled={no} onClick={() => put(item, 1)}>+</button>
            </span>}
          </li>
        )
      })}
    </ul>
  )
}
export function FoodMenu() {
  const empty = useCart().length === 0
  return <>{empty && <p className="hint">Mizo food from Thingpui Dawr, brought to wherever you are. You can walk on while you wait: the rider follows you.</p>}<Goods list={CAFE_ITEMS} /></>
}
/** Everything the Store has, brought to you (Rin, 2026-12-26). */
export function StoreShelves() {
  const at = useStore((s) => s.aisle)
  const [q, setQ] = useState('')
  const find = q.trim().toLowerCase()
  const list = find ? ALL.filter((k) => nameOf(k).toLowerCase().includes(find)) : (AISLES.find((a) => a.id === at) ?? AISLES[0]).goods
  return (
    <>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the Store" aria-label="Search the Store" autoComplete="off" />
      {!find && <div className="aisles" role="tablist" aria-label="Store">{AISLES.map((a) => <button key={a.id} className="btn" role="tab" aria-selected={a.id === at} aria-pressed={a.id === at} onClick={(e) => { set({ aisle: a.id }); e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }) }}>{a.name}</button>)}</div>}
      {list.length ? <Goods key={find || at} list={list} /> : <p className="hint">The Store has nothing like that.</p>}
    </>
  )
}
/** What the whole order costs, and sending it off. It stays while you look at the other tabs. */
export function OrderFoot() {
  const cart = useCart()
  const coins = useStore((s) => s.coins)
  const here = useHere()
  const meet = useMeet()
  const from = pickupOf(cart)
  const way = useMemo(() => wayTo(from.x, from.z), [from])
  const to = meet(here)
  const far = Math.round(metresOn(way, to.x, to.z))
  const total = dishesCost(cart) + fareFor(far)
  const count = cart.reduce((n, d) => n + d.n, 0)
  return (
    <>
      {to !== here && <ZoneNote text="Your rider hands you the order at the entrance." />}
      {count > 0 && (
        <div className="jobs-foot">
          <p className="in-order"><span>{menu(cart)}<small>{dishesCost(cart).toLocaleString('en-IN')} + {fareFor(far)} delivery, {metres(far)}</small></span><button className="btn" onClick={() => { set({ cart: {} }); blip('tap') }}>Clear</button></p>
          {count > JOBS.portions ? <button className="btn primary" disabled>At most {JOBS.portions} things in one order</button>
            : coins < total ? <button className="btn primary" onClick={() => set({ phone: null, modal: { k: 'coins' } })}>Top up: {total.toLocaleString('en-IN')} coins needed</button>
              : <button className="btn primary" onClick={() => send({ t: 'jobAsk', kind: 'food', dishes: cart })}>Order for <Coins n={total} /></button>}
        </div>
      )}
    </>
  )
}
