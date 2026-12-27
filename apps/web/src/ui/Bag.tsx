import { type FlowerItem, isFlower, HIKE_BAG, ITEMS, ITEM_PRICE, type ItemId, PROJECTOR, RIDES, RUAI_PLATE, SPEAKER, WORK_ITEM, isBlaster, isCampItem, isFloaty, isKayak, isRod, isStock } from '@winter-fest/shared'
import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react'
import { equip, isPlanted, useHeld } from '../lib/actions.ts'
import { bagFill, bagSlots, canLeave, carried, emptyBag, outside, pack } from '../lib/bag.ts'
import { ride } from '../lib/runtime.ts'
import { get, set, useStore } from '../lib/store.ts'
import { useFresh } from '../lib/flowers.ts'
import { Icon, ItemIcon } from './Icon.tsx'

export const useCarried = () => {
  const items = useStore((s) => s.items)
  const left = useStore((s) => s.left)
  const owned = useStore((s) => s.owned)
  return useMemo(() => carried({ items, left, owned }), [items, left, owned])
}
const close = () => set({ bag: false, swap: null })

/** The bag has two sides: using what is in it, and packing it (Rin, 2026-12-26). */
export function Bag() {
  const packing = useStore((s) => s.bag === 'pack')
  const slots = useStore(bagSlots)
  const full = useStore(bagFill)
  const more = useStore(outside)
  useEffect(() => () => set({ swap: null }), [])
  return (
    <section className={`bag panel${packing ? ' packing' : ''}`} aria-label="Bag">
      <header><h2>Bag</h2><span aria-live="polite">{full} of {slots}</span><button className="icon-btn" aria-label="Close bag" onClick={close}><Icon n="close" /></button></header>
      <div className="seg" role="tablist" aria-label="Bag">
        <button role="tab" aria-selected={!packing} onClick={() => set({ bag: true, swap: null })}>Use</button>
        <button role="tab" aria-selected={packing} onClick={() => set({ bag: 'pack' })}>Pack{more > 0 && <small> {more} not in bag</small>}</button>
      </div>
      {packing ? <Packing /> : <Using />}
    </section>
  )
}

/** One tap holds the item and uses it, and closes the bag. On a computer, drag to reorder. */
function Using() {
  const items = useCarried()
  const stock = useStore((s) => s.stock)
  const hold = useStore((s) => s.hold)
  const touch = useStore((s) => s.touch)
  const [drag, setDrag] = useState<ItemId | null>(null)
  const [over, setOver] = useState<ItemId | null>(null)
  const use = (id: ItemId) => {
    if (get().hold !== id) equip(id)
    // Planted already, so its app opened. Fresh out of the bag it is held first: it goes down where you choose
    if (id === SPEAKER.item || id === PROJECTOR.item) return get().hold === id ? close() : undefined
    // A blaster is aimed and fired from the world, and a gift is shown off in the hand
    if (id !== 'scoopNet' && !isBlaster(id) && id !== 'gift' && !isPlanted(id) && !isCampItem(id) && !isRod(id) && !isKayak(id) && !isFloaty(id)) {
      if (RIDES[id]) { if (!ride.on) useHeld() } else useHeld()
    }
    close()
  }
  return (
    <>
      {!items.length && <p className="hint">Your bag is empty. Open Pack to put things in.</p>}
      <ul>{items.map((id, i) => (
        <li key={id} draggable={!touch} className={[drag === id && 'dragging', over === id && drag !== id && 'over'].filter(Boolean).join(' ') || undefined}
          onDragStart={(e) => { setDrag(id); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { setDrag(null); setOver(null) }}
          onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(id) } }} onDrop={(e) => { e.preventDefault(); if (drag) reorder(drag, id); setDrag(null); setOver(null) }}>
          <button aria-pressed={hold === id} title={`${ITEMS[id].use} ${ITEMS[id].name.toLowerCase()}`} onClick={() => use(id)}>
            {!touch && i < 9 && <kbd>{i + 1}</kbd>}<ItemIcon item={id} size={40} /><b>{ITEMS[id].name}</b><small>{isFlower(id) ? <FlowerNote item={id} /> : isStock(id) ? `${ITEMS[id].use} · ${stock[id]} left` : ITEMS[id].use}</small>
          </button>
          {!ITEM_PRICE[id] && id !== WORK_ITEM && id !== RUAI_PLATE && <button className="give" aria-label={`Give ${ITEMS[id].name}`} title="Give to someone" onClick={() => { close(); set({ modal: { k: 'give', item: id } }) }}><Icon n="give" size={16} /></button>}
        </li>
      ))}</ul>
      {hold ? <footer><button className="btn grow" onClick={() => { equip(hold); close() }}>Put away the {ITEMS[hold].name.toLowerCase()}</button></footer>
        : <p className="hint">Tap something to use it.{!touch && ' Drag to reorder: the first nine are on keys 1 to 9.'}</p>}
    </>
  )
}
/** How many there are, and how long the first of them stays fresh. */
function FlowerNote({ item }: { item: FlowerItem }) {
  const n = useStore((s) => s.stock[item])
  const left = useFresh(item)
  return left ? `${n} · ${left}` : `${n} left`
}
/** Puts one thing in the place of another. */
function reorder(item: ItemId, to: ItemId) {
  if (item === to) return
  const next = get().items.filter((i) => i !== item)
  next.splice(next.indexOf(to), 0, item)
  set({ items: next })
}

/** Your bag above and all the rest below. A tap, or a drag on a computer, moves a thing to the other side. */
function Packing() {
  const inside = useCarried().filter(canLeave)
  const items = useStore((s) => s.items)
  const stock = useStore((s) => s.stock)
  const slots = useStore(bagSlots)
  const swap = useStore((s) => s.swap)
  const touch = useStore((s) => s.touch)
  const hiking = useStore((s) => s.owned.includes(HIKE_BAG))
  const [q, setQ] = useState('')
  const [drag, setDrag] = useState<ItemId | null>(null)
  const [over, setOver] = useState<ItemId | 'in' | 'out' | null>(null)
  const top = useRef<HTMLDivElement>(null)
  // What has to come out is up there
  useEffect(() => { if (swap) top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [swap])
  const rest = items.filter((i) => canLeave(i) && !inside.includes(i))
  const want = q.trim().toLowerCase()
  const shown = rest.filter((i) => ITEMS[i].name.toLowerCase().includes(want))
  const free = slots - inside.length
  const drop = (e: DragEvent, where: 'in' | 'out', on?: ItemId) => {
    e.preventDefault()
    e.stopPropagation()
    if (drag) {
      const was = inside.includes(drag)
      if (where === 'out') pack(drag, false)
      else if (was) { if (on) reorder(drag, on) }
      else pack(drag, true, free > 0 ? undefined : on)
    }
    setDrag(null)
    setOver(null)
  }
  const tile = (id: ItemId, packed: boolean) => {
    const name = ITEMS[id].name
    const label = !packed ? `Put ${name} in the bag` : swap ? `Take ${name} out for ${ITEMS[swap].name}` : `Take ${name} out of the bag`
    return (
      <li key={id} draggable={!touch} className={[drag === id && 'dragging', packed && over === id && drag !== id && 'over', swap === id && 'coming'].filter(Boolean).join(' ') || undefined}
        onDragStart={(e) => { setDrag(id); set({ swap: null }); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { setDrag(null); setOver(null) }}
        onDragOver={(e) => { if (drag && packed) { e.preventDefault(); e.stopPropagation(); setOver(id) } }} onDrop={(e) => drop(e, packed ? 'in' : 'out', packed ? id : undefined)}>
        <button aria-label={label} title={label} onClick={() => (!packed ? (swap === id ? set({ swap: null }) : pack(id, true)) : swap ? pack(swap, true, id) : pack(id, false))}>
          <ItemIcon item={id} size={34} /><b>{name}</b>{isStock(id) && <small>{stock[id]}</small>}
          <i aria-hidden="true">{!packed ? '+' : swap ? '⇄' : '−'}</i>
        </button>
      </li>
    )
  }
  const area = (where: 'in' | 'out') => ({
    onDragOver: (e: DragEvent) => { if (drag) { e.preventDefault(); setOver(where) } },
    onDrop: (e: DragEvent) => drop(e, where),
  })
  return (
    <>
      <div ref={top} className={`pack-in${swap ? ' choose' : ''}${over === 'in' && drag && !inside.includes(drag) ? ' over' : ''}`} {...area('in')}>
        {swap
          ? <p className="pack-swap" role="status"><ItemIcon item={swap} size={30} /><span><b>Your bag is full</b><small>Tap what to take out for the {ITEMS[swap].name.toLowerCase()}.</small></span><button className="btn" onClick={() => set({ swap: null })}>Cancel</button></p>
          : <h3>In your bag<small>{free > 0 ? `Room for ${free} more` : 'Full'}</small>{inside.length > 0 && <button className="link" onClick={emptyBag}>Take all out</button>}</h3>}
        <ul className="pack">
          {inside.map((i) => tile(i, true))}
          {Array.from({ length: Math.max(0, free) }, (_, i) => <li key={`free${i}`} className="free" aria-hidden="true" />)}
        </ul>
      </div>
      <div className={`pack-out${over === 'out' && drag && inside.includes(drag) ? ' over' : ''}`} {...area('out')}>
        <h3>Not in your bag<small>{rest.length}</small></h3>
        {rest.length > 12 && <input className="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your things" aria-label="Search your things" />}
        {shown.length ? <ul className="pack">{shown.map((i) => tile(i, false))}</ul> : <p className="hint">{want ? 'Nothing with that name.' : 'You carry everything you have.'}</p>}
      </div>
      <p className="hint">{touch ? 'Tap' : 'Click or drag'} to move things. Nothing gets lost: what is not in your bag waits in your inventory.{!hiking && free <= 0 && ' A hiking bag from the Store holds 20.'}</p>
    </>
  )
}
