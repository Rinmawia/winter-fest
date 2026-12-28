import { type Craft, ITEMS, type ItemId, SPEAKER, canTake, isCargo, isFlower, isFood, isStock } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { craftOff, dropAnchor, floatSpeaker, myFloaty, myStood, satUp, sipFrom, sitUp, stow, takeRod, unstow } from '../lib/river.ts'
import { myTag, openSpeaker, useSpeakers } from '../lib/speakers.ts'
import { get, set, useStore } from '../lib/store.ts'
import { useCarried } from './Bag.tsx'
import { ItemIcon } from './Icon.tsx'

/** While you lie on a floaty: its anchor, what is on board, and the way off (Rin, 2026-12-28). */
export function FloatyBar({ craft }: { craft: Craft }) {
  const steers = useStore((s) => craft.crew[0] === s.myId)
  const [up, setUp] = useState(satUp)
  // The Sit and Lie down emotes change it as well, and they live outside the store
  useEffect(() => { const t = setInterval(() => setUp(satUp()), 300); return () => clearInterval(t) }, [])
  const rod = useStore((s) => myStood(s)?.craft === craft.id)
  const cargo = craft.cargo ?? []
  return (
    <div className="ride-seat in-tent river-bar floaty-bar" role="group" aria-label="Your floaty">
      {steers && <button className={craft.anchor ? 'btn' : 'btn primary'} onClick={() => dropAnchor(!craft.anchor)}>{craft.anchor ? 'Pull up anchor' : 'Drop anchor'}</button>}
      <button className="btn" onClick={() => set({ modal: { k: 'floaty' } })}>On board {cargo.filter(Boolean).length}/{cargo.length}</button>
      <button className="btn" onClick={() => { sitUp(!up); setUp(!up) }}>{up ? 'Lie down' : 'Sit up'}</button>
      {rod && <button className="btn" onClick={takeRod}>Take your rod</button>}
      <button className="btn" onClick={craftOff}>Get off</button>
    </div>
  )
}

/** The place for a speaker, the slots, and what in your bag fits into them. */
export function OnBoard() {
  const craft = useStore(myFloaty)
  const players = useStore((s) => s.players)
  const speaker = useSpeakers((s) => s.list.find((x) => x.on !== undefined && x.on === craft?.id))
  const owns = useStore((s) => s.owned.includes(SPEAKER.item))
  const stock = useStore((s) => s.stock)
  const bag = useCarried().filter((i) => isCargo(i) && (!isStock(i) || stock[i] > 0))
  if (!craft) return <p>You are not on a floaty.</p>
  const tag = myTag()
  const cargo = craft.cargo ?? []
  const mine = speaker?.id === tag
  const full = !cargo.includes(null)
  const who = (by: string, name: string) => (by === tag ? 'Yours' : `From ${Object.values(players).find((p) => p.tag === by)?.name ?? name}`)
  return (
    <>
      <section>
        <h3 className="desk-h">Speaker</h3>
        <ul className="camp-guests floaty-list">
          <li><ItemIcon item={SPEAKER.item} size={34} />
            <span>{speaker ? speaker.song?.title ?? (mine ? 'Your speaker' : `${speaker.name}'s speaker`) : owns ? 'No speaker on board' : 'No speaker on board. The Store has one.'}</span>
            {speaker && <button className="btn" onClick={() => openSpeaker(speaker.id)}>Music</button>}
            {mine ? <button className="btn" onClick={() => floatSpeaker(false)}>Take off</button> : !speaker && owns && <button className="btn primary" onClick={() => floatSpeaker(true)}>Set yours here</button>}
          </li>
        </ul>
      </section>
      <section>
        <h3 className="desk-h">Slots</h3>
        <ul className="camp-guests floaty-list">{cargo.map((x, i) => (
          <li key={i}>{x ? <><ItemIcon item={x.item} size={34} /><span>{ITEMS[x.item].name}<small>{who(x.by, x.name)}</small></span></> : <><i className="empty-slot" aria-hidden="true" /><span className="dim">Free</span></>}
            {x && isFood(x.item) && <button className="btn primary" onClick={() => sipFrom(i)}>{ITEMS[x.item].use}</button>}
            {x && canTake(x.item, x.by, tag) && <button className="btn" onClick={() => unstow(i)}>Take</button>}
          </li>
        ))}</ul>
        <p className="hint">Food and drinks are for everybody on board. When the floaty is packed up, everything goes back to whoever brought it.</p>
      </section>
      <section>
        <h3 className="desk-h">From your bag</h3>
        {bag.length === 0 ? <p className="hint">Nothing in your bag fits. Bring drinks, food, flowers or a lantern.</p>
          : full ? <p className="hint">All slots are full. Take something out first.</p>
          : <div className="floaty-bag">{bag.map((i: ItemId) => <button key={i} className="btn" onClick={() => stow(i)}><ItemIcon item={i} size={26} />{ITEMS[i].name}{isStock(i) && (isFood(i) || isFlower(i)) && <small>{get().stock[i]}</small>}</button>)}</div>}
      </section>
    </>
  )
}
