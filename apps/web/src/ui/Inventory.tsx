import { type Wilts, freshFor, isFlower, PROJECTOR, SPEAKER, PRO_CAMERA, ITEMS, RUAI_PLATE, ITEM_PRICE, type ItemId, isDisabledItem, PETS, isWeapon, type PetId, type PetKind, type Slot, isBlaster, keepsCopy, LEGENDS, legendOf, nameOf, petOf, pieceOf, priceOf, RIDES, saidOf } from '@winter-fest/shared'
import { useState } from 'react'
import { equip, useHeld } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
import { bagFill, bagSlots, canLeave, carried, pack } from '../lib/bag.ts'
import { loadLocal, saveCharacter, saveLocal } from '../lib/cookies.ts'
import { togglePet } from '../lib/fun.ts'
import { send } from '../lib/net.ts'
import { buyGift } from '../lib/shop.ts'
import { ride, serverNow } from '../lib/runtime.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { LEGEND_LOOKS, tryOn } from './Editor.tsx'
import { Face, Figure, Piece } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { usePeople } from './people.tsx'

type Kind = 'toy' | 'piece' | 'skin' | 'pet'
type Tab = 'all' | 'toys' | 'clothes' | 'skins' | 'pets'
const TABS: Record<Tab, string> = { all: 'All', toys: 'Toys', clothes: 'Clothes', skins: 'Skins', pets: 'Pets' }
const SLOT_NAMES: Record<Slot, string> = {
  face: 'Face', brows: 'Brows', eyes: 'Eyes', lips: 'Lips', hair: 'Hair', beard: 'Beard', top: 'Top', outer: 'Jacket', bottom: 'Bottoms', legs: 'Socks', shoes: 'Shoes',
  hat: 'Hat', glasses: 'Glasses', neck: 'Neck', ears: 'Ears', bag: 'Bag', back: 'Back', hands: 'Hands',
}

/** One thing in the inventory. `giftable` things are kept by the server and can change owner. */
interface Thing { key: string; kind: Kind; name: string; sub: string; giftable: boolean }

/** "Wilts in 3 days", for the first of these flowers. */
const wilting = (id: ItemId, wilts: Wilts) => { const at = isFlower(id) && wilts[id]?.[0]; return at ? `Wilts in ${freshFor(at - serverNow())}` : null }
function listThings(items: ItemId[], owned: string[], wilts: Wilts): Thing[] {
  const toys: Thing[] = items.filter((id) => !isWeapon(id) && !isDisabledItem(id)).map((id) => ({ key: id, kind: 'toy', name: ITEMS[id].name, sub: wilting(id, wilts) ?? (ITEM_PRICE[id] ? 'Bought' : keepsCopy(id) ? 'You never run out' : 'Found'), giftable: owned.includes(id) }))
  const pieces: Thing[] = owned.flatMap((k) => {
    const p = pieceOf(k)
    return p ? [{ key: k, kind: 'piece' as const, name: p.piece.name, sub: SLOT_NAMES[p.slot], giftable: true }] : []
  })
  const skins: Thing[] = owned.flatMap((k) => {
    const id = legendOf(k)
    return id ? [{ key: k, kind: 'skin' as const, name: LEGENDS[id].name, sub: 'Skin', giftable: true }] : []
  })
  const pets: Thing[] = owned.flatMap((k) => {
    const id = petOf(k)
    return id ? [{ key: k, kind: 'pet' as const, name: PETS[id].name, sub: (PETS[id] as PetKind).price ? 'Pet' : 'Carnival prize', giftable: true }] : []
  })
  return [...toys, ...pieces, ...skins, ...pets]
}

/** A picture for anything that can be owned. */
export function ThingIcon({ k, size = 44 }: { k: string; size?: number }) {
  const look = useStore((s) => s.me?.look ?? s.draft.look)
  const pet = petOf(k)
  if (pet) {
    const p = PETS[pet] as PetKind
    return <span className="pet-dot" style={{ width: size, height: size, background: `linear-gradient(135deg, ${p.c[0]}, ${p.c[1]})` }}><Icon n="paw" size={size * 0.55} /></span>
  }
  const legend = legendOf(k)
  if (legend) return <span className="inv-piece" style={{ width: size, height: size }}><Figure look={LEGEND_LOOKS[legend]} /></span>
  const piece = pieceOf(k)
  if (piece) return <span className="inv-piece" style={{ width: size, height: size }}><Piece slot={piece.slot} id={piece.id} look={look} /></span>
  return <ItemIcon item={k as ItemId} size={size} />
}

/** Puts a piece or a skin on right away, without the editor. A skin that is on already comes off. */
export function wear(key: string) {
  const p = pieceOf(key)
  const legend = legendOf(key)
  const me = get().me
  if ((!p && !legend) || !me) return
  const off = !!legend && me.look.legend === legend
  const next = { name: me.name, look: { ...me.look, ...(p ? { [p.slot]: p.id } : { legend: off ? undefined : legend }) } }
  saveCharacter(next)
  set({ me: next, draft: next })
  send({ t: 'look', name: next.name, look: next.look })
  blip('tap')
  toast(off ? 'Back to your own look' : `Wearing your ${saidOf(key)}`)
}

/** The phone's inventory: everything found, bought or won, in one place, with a way to use or gift each one. */
export function InventoryApp({ Bar }: { Bar: (p: { title: string; children?: React.ReactNode }) => React.ReactNode }) {
  const items = useStore((s) => s.items)
  const owned = useStore((s) => s.owned)
  const hold = useStore((s) => s.hold)
  const look = useStore((s) => s.me?.look)
  const pets = useStore((s) => s.pets)
  const left = useStore((s) => s.left)
  const has = { items, left, owned }
  const inBag = carried(has)
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const all = listThings(items, owned, useStore((s) => s.wilts))
  const of = (t: Tab) => all.filter((x) => t === 'all' || (t === 'toys' ? x.kind === 'toy' : t === 'clothes' ? x.kind === 'piece' : t === 'skins' ? x.kind === 'skin' : x.kind === 'pet'))
  const want = q.trim().toLowerCase()
  const shown = of(tab).filter((x) => !want || x.name.toLowerCase().includes(want) || x.sub.toLowerCase().includes(want))
  const close = () => set({ phone: null })

  const use = (id: ItemId) => {
    if (get().hold !== id) equip(id)
    // Planted already, so its app opened. Fresh out of the bag it is held first: it goes down where you choose
    if (id === SPEAKER.item || id === PROJECTOR.item) return get().hold === id ? close() : undefined
    // Opens the camera in place of this screen
    if (id === PRO_CAMERA) return useHeld()
    if (!isBlaster(id) && id !== 'gift') {
      if (RIDES[id]) { if (!ride.on) useHeld() } else useHeld()
    }
    close()
  }
  const main = (t: Thing): { label: string; on?: boolean; run: () => void } => {
    if (t.kind === 'toy') return hold === t.key ? { label: 'Put away', on: true, run: () => { equip(t.key as ItemId); close() } } : { label: 'Use', run: () => use(t.key as ItemId) }
    if (t.kind === 'pet') {
      const out = pets.includes(petOf(t.key)!)
      return { label: out ? 'Send home' : 'Bring out', on: out, run: () => togglePet(petOf(t.key) as PetId) }
    }
    if (t.kind === 'skin') {
      const on = look?.legend === legendOf(t.key)
      return { label: on ? 'Take off' : 'Wear', on, run: () => wear(t.key) }
    }
    const p = pieceOf(t.key)!
    const on = look?.[p.slot] === p.id
    return on ? { label: 'Restyle', on: true, run: () => tryOn(t.key) } : { label: 'Wear', run: () => wear(t.key) }
  }
  return (
    <>
      <Bar title="Inventory" />
      <div className="work inv-app">
        <div className="seg" role="tablist" aria-label="Show">
          {(Object.keys(TABS) as Tab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{TABS[t]} <small>{of(t).length}</small></button>)}
        </div>
        {all.length > 8 && <input className="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your things" aria-label="Search your things" />}
        {(tab === 'all' || tab === 'toys') && <p className="bag-count"><Icon n="bag" size={20} /><span><b>Your bag: {bagFill(has)} of {bagSlots(has)}</b><small>All the rest stays here for you.</small></span><button className="btn primary" onClick={() => set({ phone: null, bag: 'pack' })}>Pack bag</button></p>}
        <ul className="inv">
          {!shown.length && <li className="empty">{want ? 'Nothing with that name.' : tab === 'clothes' ? 'Clothes you buy or win show up here.' : tab === 'skins' ? 'Skins you buy or get as a gift show up here.' : tab === 'pets' ? 'Pets from the pet shop and the carnival live here.' : 'Nothing here yet.'}</li>}
          {shown.map((t) => {
            const m = main(t)
            const item = t.kind === 'toy' && canLeave(t.key as ItemId) ? (t.key as ItemId) : null
            const packed = !!item && inBag.includes(item)
            const free = t.kind === 'toy' && t.key !== RUAI_PLATE && !ITEM_PRICE[t.key as ItemId]
            return (
              <li key={t.key} className={[m.on && 'on', item && 'two'].filter(Boolean).join(' ') || undefined}>
                <ThingIcon k={t.key} />
                <span><b>{t.name}</b><small>{m.on ? (t.kind === 'pet' ? 'Out with you' : t.kind === 'piece' || t.kind === 'skin' ? 'Wearing' : 'In your hand') : t.sub}</small></span>
                <div>
                  <button className={m.on ? 'btn' : 'btn primary'} onClick={m.run}>{m.label}</button>
                  {item && <button className="btn in-bag" aria-pressed={packed} aria-label={`${ITEMS[item].name}: ${packed ? 'take out of the bag' : 'put in the bag'}`} title={packed ? 'Take out of the bag' : 'Put in the bag'} onClick={() => pack(item, !packed)}><Icon n="bag" size={18} />{packed ? 'In bag' : 'Put in bag'}</button>}
                  {t.giftable && <button className="btn icon" aria-label={`Gift ${t.name}`} title="Gift to someone" onClick={() => set({ modal: { k: 'gift', key: t.key } })}><Icon n="give" size={18} /></button>}
                  {free && <button className="btn icon" aria-label={`Give ${t.name}`} title="Give to someone nearby" onClick={() => set({ modal: { k: 'give', item: t.key as ItemId } })}><Icon n="give" size={18} /></button>}
                </div>
              </li>
            )
          })}
        </ul>
        <p className="hint">Bought and won things can be gifted to anyone at the fest, pets and skins too. Once they accept, it is theirs and leaves your inventory.</p>
      </div>
    </>
  )
}

/** Pick who gets a bought or won thing. They have to accept before it moves. With `buy` it is a new one, paid with your coins when they accept. */
export function GiftTo({ k, buy, to, done }: { k: string; buy?: boolean; to?: string; done: () => void }) {
  const { list, search } = usePeople()
  const blocked = useStore((s) => s.blocked)
  const [wrap, setWrap] = useState(() => loadLocal('giftWrap', true))
  const choose = (w: boolean) => { setWrap(w); saveLocal('giftWrap', w); blip(w ? 'rustle' : 'tap') }
  const coins = useStore((s) => s.coins)
  // Buying takes one more tap than picking the person, since it costs coins
  const [who, setWho] = useState(to)
  const chosen = useStore((s) => (who ? s.players[who] : undefined))
  const price = (priceOf(k) ?? 0).toLocaleString('en-IN')
  const pick = (id: string, name: string) => {
    if (buy) return setWho(id)
    send({ t: 'gift', to: id, key: k, wrap })
    toast(wrap ? `Wrapped your ${saidOf(k)} for ${name}. They open it once they accept.` : `Offered your ${saidOf(k)} to ${name}. It moves once they accept.`)
    done()
  }
  const pay = () => {
    if (!chosen || !buyGift(chosen.id, k, wrap)) return
    toast(`Offered the ${saidOf(k)} to ${chosen.name}. You pay once they accept.`)
    done()
  }
  const people = list.filter((p) => !blocked.includes(p.id))
  return (
    <>
      <p className="gift-what"><ThingIcon k={k} size={52} /><span><b>{nameOf(k)}</b><small>{buy ? `${price} coins, taken once they accept. You have ${coins.toLocaleString('en-IN')}.` : 'It leaves your inventory once they accept. This cannot be undone.'}</small></span></p>
      <div className="gift-how" role="radiogroup" aria-label="How to give it">
        <button role="radio" aria-checked={!wrap} className={`btn${!wrap ? ' on' : ''}`} onClick={() => choose(false)}><Icon n="give" size={20} /><span><b>Give directly</b><small>They see what it is</small></span></button>
        <button role="radio" aria-checked={wrap} className={`btn${wrap ? ' on' : ''}`} onClick={() => choose(true)}><span className="mini-box" aria-hidden="true" /><span><b>Wrap as a gift</b><small>A surprise to unwrap</small></span></button>
      </div>
      {!to && search}
      {!to && <ul className="near">
        {!people.length && <li className="empty">Nobody else is here yet.</li>}
        {people.map((p) => <li key={p.id}><button className={`btn${buy && who === p.id ? ' on' : ''}`} aria-pressed={buy ? who === p.id : undefined} onClick={() => pick(p.id, p.name)}><Face name={p.name} look={p.look} size={32} />{p.name}</button></li>)}
      </ul>}
      {buy && <button className="btn primary gift-pay" disabled={!chosen} onClick={pay}>{chosen ? <><Icon n="coin" size={18} />{`Gift to ${chosen.name} for ${price}`}</> : to ? 'They have left the fest' : 'Pick who gets it'}</button>}
    </>
  )
}

/** Offers of bought and won things, shown with the other requests. */
export function GiftAsks() {
  const gifts = useStore((s) => s.gifts)
  const players = useStore((s) => s.players)
  const answer = (from: string, ok: boolean) => {
    send({ t: 'takeGift', from, ok })
    set({ gifts: get().gifts.filter((g) => g.from !== from) })
    if (ok) blip('good')
  }
  return gifts.map((g) => (
    <div key={`g${g.from}`} className="panel" role="alertdialog" aria-label="Gift">
      {g.wrap
        ? <p className="offer"><span className="mini-box big" aria-hidden="true" /><span><b>{players[g.from]?.name}</b> sent you a wrapped gift. Accept to open it.</span></p>
        : <p className="offer"><ThingIcon k={g.key} size={44} /><span><b>{players[g.from]?.name}</b> wants to gift you {petOf(g.key) ? 'their pet,' : g.buy ? 'a new' : legendOf(g.key) ? 'their' : 'a'} {saidOf(g.key)}.</span></p>}
      <div><button className="btn" onClick={() => answer(g.from, false)}>No thanks</button><button className="btn primary" onClick={() => answer(g.from, true)}>Accept</button></div>
    </div>
  ))
}
