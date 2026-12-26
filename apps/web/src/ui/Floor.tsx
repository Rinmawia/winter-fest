import { Anim, FLOOR, FLOOR_MOVES, type FloorTurn } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { myEmotes } from '../lib/actions.ts'
import { pickMove } from '../lib/floor.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon } from './Icon.tsx'

const left = (t: FloorTurn) => Math.max(0, Math.ceil((t.until - serverNow()) / 1000))
function useTick() {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t) }, [])
}
/** Waving and sitting down are no dances. */
const STILL: ReadonlySet<number> = new Set([Anim.wave, Anim.sit, Anim.lie, Anim.sorry, Anim.twirl, Anim.float, Anim.conjure, Anim.horn])

/** While it is your turn on the dance floor: the time left, what you were given, and the dances. */
export function FloorBar() {
  const mine = useStore((s) => s.floor.find((t) => t.id === s.myId))
  return mine ? <Bar t={mine} /> : null
}
function Bar({ t }: { t: FloorTurn }) {
  useTick()
  const owned = useStore((s) => s.owned)
  const move = useStore((s) => s.floorMove)
  const more = myEmotes(owned).filter((e) => !STILL.has(e.code)).map((e) => ({ code: e.code, name: e.label }))
  const s = left(t)
  return (
    <section className="floor-bar" aria-label="Dance floor">
      <p><b className={s <= 5 ? 'low' : ''}>{s}s</b><i aria-hidden="true"><u style={{ width: `${Math.max(0, Math.min(1, (t.until - serverNow()) / FLOOR.turnMs)) * 100}%` }} /></i><span><Icon n="coin" size={16} />{t.got}</span></p>
      <div className="chips" role="radiogroup" aria-label="Your dance">{[...FLOOR_MOVES, ...more].map((m) => <button key={m.code} role="radio" aria-checked={m.code === move} onClick={(e) => { pickMove(m.code); if (e.detail) e.currentTarget.blur() }}>{m.name}</button>)}</div>
    </section>
  )
}

/** Coins for the people who dance, from the people around them. */
export function FloorGifts() {
  useTick()
  const floor = useStore((s) => s.floor)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const blocked = useStore((s) => s.blocked)
  const coins = useStore((s) => s.coins)
  const on = floor.filter((t) => t.id !== myId && players[t.id] && !blocked.includes(t.id) && left(t) > 0)
  return (
    <>
      <div className="shop-top"><p className="pile-left">{on.length ? 'Tap an amount to give it to a dancer.' : 'Nobody is dancing right now. Step on the floor and be the first.'}</p>
        <button className="coin-chip" onClick={() => set({ modal: { k: 'coins' } })}><Icon n="coin" size={18} />{coins.toLocaleString('en-IN')}<b>Top up</b></button></div>
      <ul className="floor-gifts">{on.map((t) => (
        <li key={t.id}><Face name={players[t.id].name} look={players[t.id].look} size={44} /><div><b>{players[t.id].name}</b><small>{left(t)} s left{t.got ? `, ${t.got} coins so far` : ''}</small></div><GiftRow to={t.id} name={players[t.id].name} coins={coins} /></li>
      ))}</ul>
      <p className="hint">The coins go straight to the dancer and cannot be taken back. Up to {FLOOR.giftMost} for one dancer in one turn.</p>
    </>
  )
}
function GiftRow({ to, name, coins }: { to: string; name: string; coins: number }) {
  return <span className="gift-row">{FLOOR.gifts.map((n) => <button key={n} className="btn" disabled={coins < n} aria-label={`Give ${name} ${n} coins`} onClick={() => send({ t: 'floorGive', to, coins: n })}><Icon n="coin" size={14} />{n}</button>)}</span>
}
/** In the menu of somebody who dances there now. */
export function FloorGiftFor({ id, name }: { id: string; name: string }) {
  const on = useStore((s) => s.floor.some((t) => t.id === id) && id !== s.myId)
  const coins = useStore((s) => s.coins)
  return on ? <div className="floor-tip"><b>Give coins for the dance</b><GiftRow to={id} name={name} coins={coins} /></div> : null
}
