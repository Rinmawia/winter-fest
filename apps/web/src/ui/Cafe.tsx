import { CAFE_ITEMS, FIREWORK, ITEMS, STOCK, type FoodItem } from '@winter-fest/shared'
import { blip } from '../lib/audio.ts'
import { send } from '../lib/net.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'

/** Thingpui Dawr: authentic Mizo food for a few coins. Each one is eaten once, or handed to a friend. */
export function CafeMenu() {
  return (
    <>
      <p className="hint">Authentic Mizo food, a few coins each. Eat or sip it from your bag, or hold it out to a friend to share.</p>
      <button className="btn to-order" onClick={() => set({ modal: null, phone: 'taxi', taxiTab: 'food' })}><Icon n="taxi" size={20} />Have it delivered to you</button>
      <ul className="guns cafe">{CAFE_ITEMS.map((f) => <Dish key={f} item={f} />)}</ul>
    </>
  )
}
function Dish({ item }: { item: FoodItem }) {
  const n = useStore((s) => s.stock[item] ?? 0)
  const coins = useStore((s) => s.coins)
  const price = STOCK[item].price
  return (
    <li>
      <ItemIcon item={item} size={52} />
      <div><b>{ITEMS[item].name}</b><small>{ITEMS[item].hint}</small>{n > 0 && <small>You have {n}.</small>}</div>
      <button className="btn primary" disabled={coins < price || n >= FIREWORK.most} onClick={() => { send({ t: 'buyStock', item }); blip('tap') }}><Icon n="coin" size={16} />{price}</button>
    </li>
  )
}
