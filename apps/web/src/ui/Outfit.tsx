import { type AvatarLook, ITEMS, LEGENDS, legendKey, type Slot, WARDROBE, nameOf, petKey, pieceKey, priceOf, unpaid, wearable } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { saveCharacter } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { unlock } from '../lib/shop.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { ItemIcon } from './Icon.tsx'
import { Model } from './Model.tsx'

/** What counts as an outfit: clothes and accessories. Face, hair and body stay your own. */
const OUTFIT: Slot[] = ['top', 'outer', 'bottom', 'legs', 'shoes', 'hat', 'glasses', 'neck', 'ears', 'bag', 'back']
const SLOT_NAMES: Partial<Record<Slot, string>> = { top: 'Top', outer: 'Jacket', bottom: 'Bottom', legs: 'Legs', shoes: 'Shoes', hat: 'Hat', glasses: 'Glasses', neck: 'Neck', ears: 'Ears', bag: 'Bag', back: 'Back' }
const coins = (n: number) => `${n.toLocaleString('en-IN')} coins`

/** Their clothes and colors on your face and body. */
const copied = (mine: AvatarLook, theirs: AvatarLook): AvatarLook => (theirs.legend ? { ...mine, legend: theirs.legend } : {
  ...mine,
  legend: undefined,
  ...Object.fromEntries(OUTFIT.map((s) => [s, theirs[s]])),
  colors: { ...mine.colors, ...Object.fromEntries(OUTFIT.filter((s) => theirs.colors[s]).map((s) => [s, theirs.colors[s]])) },
})
function put(look: AvatarLook) {
  const me = get().me
  if (!me) return
  const next = { name: me.name, look: wearable(look, get().owned) }
  saveCharacter(next)
  set({ me: next, draft: next })
  send({ t: 'look', name: next.name, look: next.look })
  blip('good')
}

/** Someone's outfit up close: every piece and what it costs, and a button to wear the same. */
export function OutfitView({ id }: { id: string }) {
  const p = useStore((s) => s.players[id])
  const owned = useStore((s) => s.owned)
  const mine = useStore((s) => s.me?.look)
  const [asking, setAsking] = useState(false)
  const [waiting, setWaiting] = useState<string[] | null>(null)
  // Once everything bought has arrived, put the whole outfit on
  useEffect(() => {
    if (!waiting || !p || !mine) return
    if (waiting.every((k) => owned.includes(k))) { put(copied(mine, p.look)); setWaiting(null); toast(`You are wearing ${p.name}'s outfit`); set({ modal: null }) }
  }, [waiting, owned, p, mine])
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => { setWaiting(null); toast('Not everything arrived. Check your bag, then copy again for the rest.') }, 10000 + Math.max(0, waiting.length - 4) * 2100)
    return () => clearTimeout(t)
  }, [waiting])
  if (!p || !mine) return <p>They have left.</p>
  const legend = p.look.legend
  // A legend covers their clothes, so it is the whole outfit
  const pieces: { key: string; slot: Slot | null; name: string; price: number; color?: string }[] = legend ? [{ key: legendKey(legend), slot: null, name: LEGENDS[legend].name, price: LEGENDS[legend].price }] : OUTFIT.filter((s) => p.look[s] !== 'none').map((s) => {
    const key = pieceKey(s, p.look[s])
    const piece = (WARDROBE[s] as Record<string, { name: string; price?: number }>)[p.look[s]]
    return { key, slot: s, name: piece?.name ?? p.look[s], price: piece?.price ?? 0, color: p.look.colors[s] }
  })
  const things = [...(p.hold ? [{ key: p.hold as string, name: ITEMS[p.hold].name }] : []), ...p.pets.map((x) => ({ key: petKey(x), name: nameOf(petKey(x)) }))]
  const want = copied(mine, p.look)
  const missing = unpaid(want, owned)
  const total = missing.reduce((n, k) => n + (priceOf(k) ?? 0), 0)
  const copy = () => {
    if (!missing.length) { put(want); toast(`You are wearing ${p.name}'s outfit`); return set({ modal: null }) }
    setAsking(true)
  }
  const buyAll = () => {
    if (get().coins < total) { toast(`You need ${coins(total - get().coins)} more for all of it.`); return set({ modal: { k: 'coins' } }) }
    // The server takes a few purchases at once, then one every two seconds
    missing.forEach((k, i) => (i < 4 ? unlock(k) : setTimeout(() => unlock(k), (i - 3) * 2100)))
    setWaiting(missing)
  }
  const tag = (price: number, key: string) => (!price ? 'Free' : owned.includes(key) ? 'Yours' : coins(price))
  return (
    <div className="outfit-view">
      <div className="model"><Model look={p.look} /></div>
      <div className="outfit-list">
        <h3 className="desk-h">Clothes and accessories</h3>
        <ul>
          {pieces.map((x) => <li key={x.key}><i style={{ background: x.color ?? 'transparent' }} /><span><b>{x.name}</b><small>{x.slot ? SLOT_NAMES[x.slot] : 'Legend skin'}</small></span><em className={x.price && !owned.includes(x.key) ? 'paid' : undefined}>{tag(x.price, x.key)}</em></li>)}
        </ul>
        {things.length > 0 && (
          <>
            <h3 className="desk-h">Items and pets</h3>
            <ul>{things.map((x) => { const price = priceOf(x.key) ?? 0; return <li key={x.key}>{x.key in ITEMS ? <ItemIcon item={x.key as keyof typeof ITEMS} size={24} /> : <i />}<span><b>{x.name}</b></span><em>{tag(price, x.key)}</em></li> })}</ul>
          </>
        )}
        {!asking && <button className="btn primary" disabled={!!waiting} onClick={copy}>Copy outfit</button>}
        {asking && (
          <div className="outfit-ask">
            <p>{missing.length === 1 ? 'One piece is' : `${missing.length} pieces are`} paid: {missing.map(nameOf).join(', ')}. Buy {missing.length === 1 ? 'it' : 'them'} for {coins(total)}, or take only the free pieces.</p>
            <button className="btn primary" disabled={!!waiting} onClick={buyAll}>{waiting ? 'Buying…' : `Buy and wear · ${coins(total)}`}</button>
            <button className="btn" disabled={!!waiting} onClick={() => { put(want); toast('Copied the free pieces'); set({ modal: null }) }}>Free pieces only</button>
          </div>
        )}
      </div>
    </div>
  )
}
