import { BAG, BOUQUETS, FLOWER, SINGLE_FLOWERS, CAMP, HIKE_BAG, CAMP_ITEMS, RIVER_ITEMS, THLENG, isDisabledItem, LEGENDS, LEGENDS_BY_PRICE, type LegendId, legendKey, PAID_EMOTES, type PaidEmote, emoteKey, ARENA_MAPS, BLASTERS, isWeapon, DEFAULT_LOOK, FREE_ITEMS, ITEMS, ITEM_PRICE, type ItemId, REWARDS, SLOTS, type Slot, WAR, POD_NAMES, POD_SIZES, SIDE_NAMES, seatOf, nameOf, pieceKey, piecesOf, priceOf } from '@winter-fest/shared'
import { GiftSkinButton, SkinPowers, SkinTabs } from './Skins.tsx'
import { useEffect, useState } from 'react'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { unlock } from '../lib/shop.ts'
import { takeFree } from '../lib/fun.ts'
import { type StoreTab, set, useStore } from '../lib/store.ts'
import { PetList } from './Fun.tsx'
import { LEGEND_LOOKS, tryOn } from './Editor.tsx'
import { Figure, Piece } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { ThingIcon } from './Inventory.tsx'
import { MapCards } from './WarLobby.tsx'
import { Armory, StockShop } from './Arms.tsx'
import { FishBuyer } from './River.tsx'
import { onHill, openStore, orderIn } from '../lib/jobs.ts'
import { leavePod } from '../lib/pods.ts'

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
      <button className="btn" onClick={() => openStore('clothes')}>See what coins buy</button>
    </>
  )
}

export const PAID = SLOTS.flatMap((slot) => Object.entries(piecesOf(slot)).filter(([, p]) => p.price).map(([id, p]) => ({ slot, id, key: pieceKey(slot, id), tag: p.tag, price: p.price! })))
export const GROUPS: { name: string; slots: Slot[] }[] = [
  { name: 'Jackets', slots: ['outer'] }, { name: 'Tops and bottoms', slots: ['top', 'bottom'] }, { name: 'Shoes and socks', slots: ['shoes', 'legs'] }, { name: 'Hats and hair', slots: ['hat', 'hair'] },
  { name: 'Wings and bags', slots: ['back', 'bag'] }, { name: 'Glasses and jewelry', slots: ['glasses', 'neck', 'ears', 'hands'] }, { name: 'Face', slots: ['face', 'eyes'] },
]
export const GEAR = (Object.keys(ITEM_PRICE) as ItemId[]).filter((i) => ITEM_PRICE[i] && !isWeapon(i) && i !== THLENG && !isDisabledItem(i))
const PLAY: Partial<Record<ItemId, string>> = { skates: 'Glide faster than walking', hoverboard: 'The fastest way round', proCamera: 'Everyone sees it in your hands', speaker: 'Run it from the Speaker app on your phone', projector: 'Run it from the Projector app on your phone' }
const TABS: Partial<Record<StoreTab, string>> = { free: 'Free', weapons: 'Weapons', fun: 'Rides & fun', flowers: 'Flowers', camping: 'Camping', river: 'Riverside', clothes: 'Clothes', skins: 'Skins', emotes: 'Emotes', pets: 'Pets' }

export function Store({ first }: { first: StoreTab }) {
  const items = useStore((s) => s.items)
  const [tab, setTab] = useState<StoreTab>(first === 'items' ? 'weapons' : first)
  const coins = useStore((s) => s.coins)
  const owned = useStore((s) => s.owned)
  const look = useStore((s) => s.draft.look)
  const plates = useStore((s) => s.thleng.phase === 'place')
  const placed = useStore((s) => s.myThleng !== null)
  const [sure, setSure] = useState<string | null>(null)
  const [skin, setSkin] = useState<LegendId>(LEGENDS_BY_PRICE[0])
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(null), 4000)
    return () => clearTimeout(t)
  }, [sure])
  const Buy = ({ k }: { k: string }) => owned.includes(k) ? <span className="have"><Icon n="check" size={16} />Yours</span>
    : <button className={sure === k ? 'btn primary' : 'btn'} aria-label={`Buy ${nameOf(k)} for ${priceOf(k)} coins`} onClick={() => { if (sure !== k) return setSure(k); setSure(null); unlock(k) }}><Icon n="coin" size={16} />{sure === k ? `Buy for ${priceOf(k)}?` : priceOf(k)}</button>
  /** Only on the evening of Dawhthlak Zan */
  const plate = plates && (
    <li><ItemIcon item={THLENG} size={60} /><div><b>{ITEMS[THLENG].name}</b><small>{ITEMS[THLENG].hint}</small></div>{placed ? <span className="have"><Icon n="check" size={16} />On the table</span> : <Buy k={THLENG} />}</li>
  )
  const shut = useStore(onHill)
  if (shut) return <><p>The Store is closed while you are up on Sakawrhmuituai Tlang or down at the Riverside. Order what you need, and it is brought to you.</p><button className="btn primary" onClick={() => orderIn(tab)}><Icon n="taxi" size={20} />Order from the Store</button></>
  return (
    <>
      <div className="shop-top">
        <div className="seg shop-tabs" role="tablist" aria-label="Store">{(Object.keys(TABS) as StoreTab[]).map((t) => <button key={t} role="tab" aria-selected={t === tab} aria-pressed={t === tab} onClick={(e) => { setTab(t); e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }) }}>{TABS[t]}</button>)}</div>
        <button className="coin-chip" onClick={() => set({ modal: { k: 'coins' } })}><Icon n="coin" size={18} />{coins.toLocaleString('en-IN')}<b>Top up</b></button>
      </div>
      {tab === 'free' ? (
        <>
          <ul className="guns">{plate}{FREE_ITEMS.map((i) => (
            <li key={i}><ItemIcon item={i} size={60} /><div><b>{ITEMS[i].name}</b><small>{ITEMS[i].hint}</small></div>{items.includes(i) ? <span className="have"><Icon n="check" size={16} />In your bag</span> : <button className="btn primary" onClick={() => takeFree(i)}>Take</button>}</li>
          ))}</ul>
          <p className="hint">Free for everyone, as many times as you like. Prizes like balloons and plushies are won at the carnival.</p>
          <button className="btn to-order" onClick={() => set({ modal: null, phone: 'taxi', taxiTab: 'food' })}><Icon n="food" size={20} />Hungry? Order in Taxi & food</button>
        </>
      ) : tab === 'emotes' ? (
        <>
          <ul className="guns">{(Object.keys(PAID_EMOTES) as PaidEmote[]).map((e) => (
            <li key={e}><span className="emote-ico"><Icon n="smile" size={44} /></span><div><b>{PAID_EMOTES[e].name}</b><small>{PAID_EMOTES[e].hint}</small></div><Buy k={emoteKey(e)} /></li>
          ))}</ul>
          <p className="hint">Bought emotes show up with the others under the smile button, and stay yours for good.</p>
        </>
      ) : tab === 'skins' ? (
        <section className="rack legends">
          <SkinTabs label="Mizo legends" all={LEGENDS_BY_PRICE.map((id) => [id, LEGENDS[id].name] as const)} tab={skin} pick={setSkin} />
          <div className="skin-page">
            <button className="show" aria-label={`Try on ${LEGENDS[skin].name}`} onClick={() => tryOn(legendKey(skin))}><Figure key={skin} look={LEGEND_LOOKS[skin]} /><em>Try on</em></button>
            <div><b>{LEGENDS[skin].name}</b><small>{LEGENDS[skin].tag}</small><p>{LEGENDS[skin].about}</p><SkinPowers id={skin} /><div className="row"><Buy k={legendKey(skin)} /><GiftSkinButton id={skin} label="Buy as a gift" /></div></div>
          </div>
          <p className="hint">Skins are yours for good. Wear them from Edit avatar, Skins. As a gift, you only pay once your friend accepts.</p>
        </section>
      ) : tab === 'pets' ? <><PetList /><p className="hint">Up to five pets can follow you at once. Bought pets glow, sparkle and do little tricks. More pets are won at the carnival games.</p></>
      : tab === 'weapons' ? <Armory />
      : tab === 'camping' ? (
        <>
          <ul className="guns">
            {CAMP_ITEMS.map((i) => <StockShop key={i} item={i} />)}
            <li><span style={{ width: 74 }}><ThingIcon k={HIKE_BAG} size={74} /></span><div><b>{nameOf(HIKE_BAG)}</b><small>Wear it on your back. Your bag holds {BAG.hiking} things instead of {BAG.slots}, you carry {CAMP.carryHiking} sticks instead of {CAMP.carry}, and have up to {CAMP.gearHiking} chairs and {CAMP.gearHiking} lanterns standing.</small></div><Buy k={HIKE_BAG} /></li>
          </ul>
          <p className="hint">Camp on the peak of Sakawrhmuituai Tlang, at the camp site on the way up or on the banks of the Riverside, day and night. Firewood is not for sale: pick up twigs and branches around the hill. You can also build a shelter by hand for no coins at all: cut bamboo, leaves and vines up there, and tap the bamboo in your bag.</p>
        </>
      ) : tab === 'flowers' ? (
        <>
          <h3 className="desk-h">Single flowers</h3>
          <ul className="guns">{SINGLE_FLOWERS.map((i) => <StockShop key={i} item={i} />)}</ul>
          <h3 className="desk-h">Bouquets</h3>
          <ul className="guns">{BOUQUETS.map((i) => <StockShop key={i} item={i} />)}</ul>
          <p className="hint">Hold one in your hand, or give it to somebody from your bag. Flowers stay fresh for {FLOWER.days} days after you buy them, then they wilt and are gone. A gift keeps the days it has left.</p>
        </>
      ) : tab === 'river' ? (
        <>
          <FishBuyer />
          <ul className="guns">{RIVER_ITEMS.map((i) => <StockShop key={i} item={i} />)}</ul>
          <p className="hint">The Riverside is at the foot of Sakawrhmuituai Tlang, down the path that leaves the hill road above the gate. Which fish bites is luck, and a better rod helps it along. The two boats there are free, for one minute a turn. Whoever swims can dive: 30 seconds on one breath, a minute with a snorkel and three with a tank of gas.</p>
        </>
      ) : tab === 'fun' ? (
        <>
          <ul className="guns">
            {plate}
            <StockShop item="kite" />
            <StockShop item="firework" />
            <StockShop item="fountain" />
            <StockShop item="bomb" />
            {GEAR.map((i) => (
              <li key={i}><ItemIcon item={i} size={74} /><div><b>{ITEMS[i].name}</b><small>{ITEMS[i].hint}</small><small>{PLAY[i]}</small></div><Buy k={i} /></li>
            ))}
          </ul>
          <p className="hint">Rides, the camera, the speaker and the projector stay yours for good. A kite is yours until the wind takes it. Fireworks, fountain crackers and bombs go once each. Buy as many as you like.</p>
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
  const seated = seatOf(war, myId) !== null
  return (
    <>
      <p>A first-person team shooter, played in rounds. Everyone has one life a round: splat the whole other team, or have more players standing when the clock runs out, to win the round. The first team to {WAR.rounds} rounds wins the match.</p>
      <p className="note" role="status">{war.phase === 'play' ? `Match ${war.n} (${POD_NAMES[war.pod]}) on ${ARENA_MAPS[war.map].name}: ${SIDE_NAMES[0]} ${war.score[0]}, ${SIDE_NAMES[1]} ${war.score[1]}, round ${war.round}${war.stage === 'fight' ? `, ${left}s left` : ''}.` : war.phase === 'over' ? 'A match just ended. The arena opens again in a moment.' : 'The arena is open. Pick a side at a pod to play.'}</p>
      <h3 className="desk-h">Pods</h3>
      <PodList />
      <p className="hint"><b>How to join:</b> walk to a pod in front of the arcade and tap the side you want, {SIDE_NAMES[0]} or {SIDE_NAMES[1]}. The first player on a pod hosts it and can start as soon as each team has a player. A full pod starts by itself. You stay on your seat until you leave or the match starts.</p>
      <h3 className="desk-h">Maps</h3>
      <MapCards />
      {!seated && <p className="hint">Players on a pod vote for the map. Ties are settled by chance.</p>}
      {seated && <button className="btn" onClick={leavePod}>Leave pod</button>}
      <h3 className="desk-h">Top scorers</h3>
      <WarTopList />
      <h3 className="desk-h">Guns</h3>
      <ul className="gun-stats">{(Object.keys(BLASTERS) as ItemId[]).map((g) => {
        const b = BLASTERS[g]!
        return <li key={g}><ItemIcon item={g} size={40} /><span><b>{ITEMS[g].name}</b><small>{b.kind}{b.scope ? `, ${b.scope}x scope` : ', no scope'}</small></span><Meter label="Damage" v={(b.power * b.balls * 1000) / b.every / 8} /><Meter label="Aim" v={1 - Math.min(1, b.loose / 1.6)} /><em>{priceOf(g) ? <><Icon n="coin" size={13} />{priceOf(g)}</> : 'Free'}</em></li>
      })}</ul>
      <ul className="earn">
        <li><Icon n="sky" /><span><b>Win</b><small>Your team takes the match.</small></span><em>{WAR.win}</em></li>
                <li><Icon n="shield" /><span><b>Play to the end</b><small>Even if your team loses.</small></span><em>{WAR.lose}</em></li>
        <li><Icon n="scope" /><span><b>MVP</b><small>Most splats in the match.</small></span><em>+{WAR.best}</em></li>
      </ul>
      <p className="hint">{account ? `Coins go to your ID for up to ${WAR.perDay} matches a day.` : 'Create an ID to collect the coins. Guests can still play.'} On a computer, click to aim with the mouse and press Esc to let it go. Everyone gets a free pistol, rifle and sniper.</p>
    </>
  )
}
/** The all-time Gel Blaster top scorers: splats, wins and MVPs. */
function WarTopList() {
  const top = useStore((s) => s.warTop)
  if (!top.length) return <p className="hint">Nobody yet. Play a match to get on the board.</p>
  return (
    <ol className="war-top">{top.map((t, i) => <li key={`${t.name}${i}`}><b>{i + 1}</b><span>{t.name}</span><em>{t.splats} splats</em><small>{t.wins} wins · {t.mvps} MVP</small></li>)}</ol>
  )
}
/** Every pod and both its sides, so friends can pick one together. */
function PodList() {
  const war = useStore((s) => s.war)
  const players = useStore((s) => s.players)
  return (
    <ul className="pod-list">{POD_SIZES.map((n, i) => {
      const l = war.lobbies[i]
      const crew = l.sides[0].length + l.sides[1].length
      return <li key={i} className={crew >= n * 2 ? 'full' : crew ? 'hosted' : ''}><b>{POD_NAMES[i]}</b><i aria-hidden="true">{l.sides.map((s, side) => <span key={side} className={`side s${side}`}>{Array.from({ length: n }, (_, k) => <u key={k} className={k < s.length ? 'on' : ''} />)}</span>)}</i><small>{SIDE_NAMES[0]} {l.sides[0].length}/{n} · {SIDE_NAMES[1]} {l.sides[1].length}/{n}{l.host ? ` · ${players[l.host]?.name ?? 'a player'} hosts` : ''}{l.startAt ? ' · starting' : ''}</small></li>
    })}</ul>
  )
}
const Meter = ({ label, v }: { label: string; v: number }) => <span className="meter" aria-label={`${label} ${Math.round(Math.min(1, v) * 10)} of 10`}><small>{label}</small><i><u style={{ width: `${Math.max(8, Math.min(1, v) * 100)}%` }} /></i></span>
