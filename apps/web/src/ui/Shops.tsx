import { BLASTERS, DEFAULT_LOOK, FREE_ITEMS, ITEMS, ITEM_PRICE, type ItemId, REWARDS, SLOTS, type Slot, TEAMS, WAR, nameOf, pieceKey, piecesOf, priceOf, teamOf } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { unlock } from '../lib/shop.ts'
import { takeFree } from '../lib/fun.ts'
import { type StoreTab, set, useStore } from '../lib/store.ts'
import { PetList } from './Fun.tsx'
import { tryOn } from './Editor.tsx'
import { Piece } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'

const signUp = (why: string) => set({ modal: { k: 'account', why } })

/** The rewards tent: today's coins, and the other ways to earn some. */
export function Daily() {
  const account = useStore((s) => s.account)
  const daily = useStore((s) => s.daily)
  const coins = useStore((s) => s.coins)
  return (
    <>
      <p className="balance"><Icon n="coin" size={30} /><b>{coins.toLocaleString('en-IN')}</b> coins</p>
      {!account ? <button className="btn primary" onClick={() => signUp(`Create an ID to get ${REWARDS.signup} coins now and ${REWARDS.daily} more every day.`)}>Create ID to claim</button>
        : <button className="btn primary" disabled={!daily} onClick={() => send({ t: 'daily' })}>{daily ? `Claim ${REWARDS.daily} coins` : 'Claimed. Come back tomorrow'}</button>}
      <ul className="earn">
        <li><Icon n="give" /><span><b>Every day</b><small>Come by and claim. A new day starts at midnight in India.</small></span><em>{REWARDS.daily}</em></li>
        <li><Icon n="user" /><span><b>Create your ID</b><small>Once, when your email is confirmed.</small></span><em>{REWARDS.signup}</em></li>
        <li><Icon n="sky" /><span><b>New high score</b><small>Take first place on an arcade game. Once a day for each game.</small></span><em>{REWARDS.record}</em></li>
      </ul>
      <button className="btn" onClick={() => set({ modal: { k: 'store', tab: 'clothes' } })}>See what coins buy</button>
    </>
  )
}

const PAID = SLOTS.flatMap((slot) => Object.entries(piecesOf(slot)).filter(([, p]) => p.price).map(([id, p]) => ({ slot, id, key: pieceKey(slot, id), tag: p.tag, price: p.price! })))
const GROUPS: { name: string; slots: Slot[] }[] = [
  { name: 'Jackets', slots: ['outer'] }, { name: 'Tops and bottoms', slots: ['top', 'bottom'] }, { name: 'Shoes and socks', slots: ['shoes', 'legs'] }, { name: 'Hats and hair', slots: ['hat', 'hair'] },
  { name: 'Wings and bags', slots: ['back', 'bag'] }, { name: 'Glasses and jewelry', slots: ['glasses', 'neck', 'ears'] }, { name: 'Face', slots: ['face', 'eyes'] },
]
const GUNS = (Object.keys(BLASTERS) as ItemId[]).filter((i) => priceOf(i))
const GEAR = (Object.keys(ITEM_PRICE) as ItemId[]).filter((i) => ITEM_PRICE[i] && !BLASTERS[i])
const PLAY: Partial<Record<ItemId, string>> = { gelRepeater: 'Twelve balls a second', gelScatter: 'Five balls a shot', gelComet: 'Splats three times the size', skates: 'Glide faster than walking', hoverboard: 'The fastest way round' }
const TABS: Record<StoreTab, string> = { free: 'Free', clothes: 'Clothes', items: 'Guns and rides', pets: 'Pets' }

export function Store({ first }: { first: StoreTab }) {
  const items = useStore((s) => s.items)
  const [tab, setTab] = useState(first)
  const coins = useStore((s) => s.coins)
  const owned = useStore((s) => s.owned)
  const look = useStore((s) => s.draft.look)
  const [sure, setSure] = useState<string | null>(null)
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(null), 4000)
    return () => clearTimeout(t)
  }, [sure])
  const Buy = ({ k }: { k: string }) => owned.includes(k) ? <span className="have"><Icon n="check" size={16} />Yours</span>
    : <button className={sure === k ? 'btn primary' : 'btn'} aria-label={`Buy ${nameOf(k)} for ${priceOf(k)} coins`} onClick={() => { if (sure !== k) return setSure(k); setSure(null); unlock(k) }}><Icon n="coin" size={16} />{sure === k ? `Buy for ${priceOf(k)}?` : priceOf(k)}</button>
  return (
    <>
      <div className="shop-top">
        <div className="seg">{(Object.keys(TABS) as StoreTab[]).map((t) => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{TABS[t]}</button>)}</div>
        <button className="coin-chip" onClick={() => set({ modal: { k: 'coins' } })}><Icon n="coin" size={18} />{coins.toLocaleString('en-IN')}<b>Top up</b></button>
      </div>
      {tab === 'free' ? (
        <>
          <ul className="guns">{FREE_ITEMS.map((i) => (
            <li key={i}><ItemIcon item={i} size={60} /><div><b>{ITEMS[i].name}</b><small>{ITEMS[i].hint}</small></div>{items.includes(i) ? <span className="have"><Icon n="check" size={16} />In your bag</span> : <button className="btn primary" onClick={() => takeFree(i)}>Take</button>}</li>
          ))}</ul>
          <p className="hint">Free for everyone, as many times as you like. Prizes like balloons and plushies are won at the carnival.</p>
        </>
      ) : tab === 'pets' ? <><PetList /><p className="hint">Up to three pets can follow you at once. More pets are won at the carnival games.</p></>
      : tab === 'items' ? (
        <>
          <ul className="guns">{[...GUNS, ...GEAR].map((i) => (
            <li key={i}><ItemIcon item={i} size={74} /><div><b>{ITEMS[i].name}</b><small>{ITEMS[i].hint}</small><small>{PLAY[i]}</small>{BLASTERS[i] && <span className="balls">{BLASTERS[i]!.colors.map((c) => <i key={c} style={{ background: c }} />)}</span>}</div><Buy k={i} /></li>
          ))}</ul>
          <p className="hint">The default gel blaster, skateboard and scooter are free in the Free tab. In Gel Blaster War all blasters do about the same damage, so these are for style. Bought items stay in your wallet for good.</p>
        </>
      ) : GROUPS.map((g) => (
        <section key={g.name} className="rack"><h3>{g.name}</h3>
          <ul>{PAID.filter((p) => g.slots.includes(p.slot)).map((p) => (
            <li key={p.key}><button className="show" aria-label={`Try on ${nameOf(p.key)}`} onClick={() => tryOn(p.key)}><Piece slot={p.slot} id={p.id} look={p.slot === 'hair' || p.slot === 'face' || p.slot === 'eyes' ? look : { ...DEFAULT_LOOK, skin: look.skin }} /><em>Try on</em></button><b>{nameOf(p.key)}</b><small>{p.tag}</small><Buy k={p.key} /></li>
          ))}</ul>
        </section>
      ))}
    </>
  )
}

/** The sign-up desk of Gel Blaster War: free to play, coins for playing. */
export function WarDesk() {
  const war = useStore((s) => s.war)
  const myId = useStore((s) => s.myId)
  const account = useStore((s) => s.account)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
  const left = Math.max(0, Math.ceil((war.at - serverNow()) / 1000))
  const inLine = war.queue.includes(myId)
  const playing = teamOf(war, myId) >= 0
  return (
    <>
      <p>Two teams, three minutes. Ten hits splat a player and score a point. Cover behind the blocks, and splat more than the other side.</p>
      <p className="note" role="status">{war.phase === 'play' ? `A match is on: ${TEAMS[0].name} ${war.score[0]}, ${TEAMS[1].name} ${war.score[1]}. About ${Math.ceil(left / 60)} min left.` : war.phase === 'over' ? 'A match just ended. The next one starts soon.' : war.phase === 'wait' ? `Starts in ${left} seconds. ${war.queue.length} of ${WAR.max} in line.` : war.queue.length ? 'One player is waiting. Join and it starts.' : 'Nobody is in line. It starts as soon as two players are.'}</p>
      {playing ? null : inLine ? <button className="btn" onClick={() => send({ t: 'war', on: false })}>Leave the line</button>
        : <button className="btn primary" onClick={() => { send({ t: 'war', on: true }); set({ modal: null }) }}><Icon n="ticket" size={20} />Join for free</button>}
      <ul className="earn">
        <li><Icon n="sky" /><span><b>Win</b><small>Your team scores more.</small></span><em>{WAR.win}</em></li>
        <li><Icon n="give" /><span><b>Draw</b><small>Same score at the end.</small></span><em>{WAR.draw}</em></li>
        <li><Icon n="shield" /><span><b>Play to the end</b><small>Even if your team loses.</small></span><em>{WAR.lose}</em></li>
        <li><Icon n="scope" /><span><b>Most splats</b><small>Top player of the match.</small></span><em>+{WAR.best}</em></li>
      </ul>
      <p className="hint">{account ? `Coins go to your ID for up to ${WAR.perDay} matches a day.` : 'Create an ID to collect the coins. Guests can still play.'} Walk around while you wait, you are taken to the arena by yourself. Everyone gets a blaster.</p>
    </>
  )
}
