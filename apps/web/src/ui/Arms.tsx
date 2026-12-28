import { POTS, type FlowerItem, BUCKETS, BUCKETS_FULL, isFlower, cleanLoadout, ATTACHMENTS, type AttachmentId, BLASTERS, FIREWORK, FREE_GUNS, ITEMS, ITEM_PRICE, type ItemId, MAG_BOOST, MELEE, attachmentKey, isBlaster, magOf, STOCK, type StockItem } from '@winter-fest/shared'
import { useFresh } from '../lib/flowers.ts'
import { useEffect, useMemo, useState } from 'react'
import { ammoLeft, armWith, inMatch, magFull, nextGun, reload, setLoadout, toggleArms } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
import { hasTent } from '../lib/camp.ts'
import { send } from '../lib/net.ts'
import { unlock } from '../lib/shop.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon, ItemIcon } from './Icon.tsx'

/**
 * The loadout for drawing. Built from the stored loadout and what is owned, and kept the same object until
 * one of them changes: a selector that builds a new object each time makes React redraw forever.
 */
export function useLoadout() {
  const loadout = useStore((s) => s.loadout)
  const owned = useStore((s) => s.owned)
  return useMemo(() => cleanLoadout(loadout, owned), [loadout, owned])
}

const GUNS = Object.keys(BLASTERS) as ItemId[]
const BLADES = Object.keys(MELEE) as ItemId[]
const KIND: Record<string, string> = { pistol: 'Pistol', rifle: 'Rifle', sniper: 'Sniper', shotgun: 'Shotgun', launcher: 'Launcher' }
const MAGS: AttachmentId[] = ['mag1', 'mag2', 'mag3']

const Meter = ({ label, v }: { label: string; v: number }) => <span className="meter" aria-label={`${label} ${Math.round(Math.min(1, v) * 10)} of 10`}><small>{label}</small><i><u style={{ width: `${Math.max(8, Math.min(1, v) * 100)}%` }} /></i></span>
function GunMeters({ id, mag = 0 }: { id: ItemId; mag?: number }) {
  const b = BLASTERS[id]!
  return <><Meter label="Damage" v={(b.power * b.balls * 1000) / b.every / 8} /><Meter label="Fire rate" v={1000 / b.every / 11} /><Meter label="Aim" v={1 - Math.min(1, b.loose / 1.6)} /><Meter label={`Mag ${magOf(b, mag)}`} v={magOf(b, mag) / 50} /></>
}
function BladeMeters({ id }: { id: ItemId }) {
  const m = MELEE[id]!
  return <><Meter label="Damage" v={m.power / 4.2} /><Meter label="Speed" v={360 / m.every} /><Meter label="Reach" v={m.range / 3} /></>
}

/** Buying asks once more on the second tap, so a stray tap never spends coins. */
function useSure() {
  const [sure, setSure] = useState<string | null>(null)
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(null), 4000)
    return () => clearTimeout(t)
  }, [sure])
  return (k: string, price: number, label = String(price)) => (
    <button className={sure === k ? 'btn primary' : 'btn'} aria-label={`Buy for ${price} coins`} onClick={() => { if (sure !== k) return setSure(k); setSure(null); unlock(k) }}>
      <Icon n="coin" size={16} />{sure === k ? `Buy for ${price}?` : label}
    </button>
  )
}

/**
 * Every weapon and attachment: pick what you carry, and buy what you do not have yet. The Weapons app
 * on the phone and the store's Weapons tab are both this.
 */
type ArmTab = 'primary' | 'attachments' | 'secondary'
let lastTab: ArmTab = 'primary'
/** What you carry right now, at a glance: the gun and its magazine, what is fitted, and the melee weapon. Tap a part to change it. */
function LoadoutCard({ go, children }: { go: (t: ArmTab) => void; children?: React.ReactNode }) {
  const l = useLoadout()
  const full = useStore((s) => magFull(l.primary, s))
  const b = BLASTERS[l.primary]!
  const chip = (on: boolean, label: string) => <span className={on ? 'chip on' : 'chip'}>{label}</span>
  return (
    <div className="loadout-card">
      <button className="part main" onClick={() => go('primary')} aria-label={`Primary: ${ITEMS[l.primary].name}. Change`}>
        <ItemIcon item={l.primary} size={64} />
        <span><small>Primary</small><b>{ITEMS[l.primary].name}</b><em>{KIND[b.kind]} · {full} per magazine</em></span>
      </button>
      <button className="part kit" onClick={() => go('attachments')} aria-label="Attachments. Change">
        {chip(l.laser, 'Laser')}{chip(l.suppressor, 'Suppressor')}{chip(l.mag > 0, l.mag ? `Mag ${['I', 'II', 'III'][l.mag - 1]}` : 'Std mag')}
      </button>
      <button className="part side" onClick={() => go('secondary')} aria-label={`Secondary: ${ITEMS[l.secondary].name}. Change`}>
        <ItemIcon item={l.secondary} size={36} /><span><small>Secondary</small><b>{ITEMS[l.secondary].name}</b></span>
      </button>
      {children}
    </div>
  )
}

/** Guns, attachments and melee weapons: equip what you own, buy the rest. One tab at a time, with your loadout on top. */
export function Armory({ card }: { card?: React.ReactNode } = {}) {
  const owned = useStore((s) => s.owned)
  const coins = useStore((s) => s.coins)
  const l = useLoadout()
  const buy = useSure()
  const [tab, setTab] = useState<ArmTab>(lastTab)
  const go = (t: ArmTab) => { lastTab = t; setTab(t); blip('tap') }
  const has = (k: string) => !ITEM_PRICE[k as ItemId] || owned.includes(k)
  const hasAtt = (a: AttachmentId) => owned.includes(attachmentKey(a))
  const nextMag = MAGS.find((a) => !hasAtt(a))
  // A row you own equips with one tap anywhere on it
  const row = (on: boolean, own: boolean, pick: () => void) => ({ className: [on && 'on', own && !on && 'pick'].filter(Boolean).join(' ') || undefined, onClick: own && !on ? pick : undefined })
  const state = (on: boolean, own: boolean, key: string, price: number) => on ? <span className="state on"><Icon n="check" size={15} />Equipped</span> : own ? <span className="state">Tap to equip</span> : buy(key, price)
  return (
    <div className="armory">
      {card ?? <LoadoutCard go={go} />}
      <div className="seg" role="tablist" aria-label="Weapons">
        {([['primary', 'Guns'], ['attachments', 'Attachments'], ['secondary', 'Melee']] as const).map(([k, name]) => <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => go(k)}>{name}</button>)}
      </div>
      {tab === 'primary' && (
        <ul className="arm-list">{GUNS.map((g) => {
          const b = BLASTERS[g]!
          const on = l.primary === g
          const own = has(g)
          return (
            <li key={g} {...row(on, own, () => { setLoadout({ primary: g }); blip('tap') })}>
              <ItemIcon item={g} size={56} />
              <div><b>{ITEMS[g].name}{FREE_GUNS.includes(g) && <i className="tag">Free</i>}</b><small>{KIND[b.kind]}{b.scope ? `, ${b.scope}x scope` : ''}</small><span className="meters"><GunMeters id={g} mag={l.mag} /></span></div>
              {state(on, own, g, ITEM_PRICE[g] ?? 0)}
            </li>
          )
        })}</ul>
      )}
      {tab === 'attachments' && (
        <ul className="arm-list atts">
          {(['laser', 'suppressor'] as const).map((a) => {
            const on = l[a]
            const own = hasAtt(a)
            return (
              <li key={a} className={on ? 'on' : undefined}>
                <span className={`att-ico ${a}`} aria-hidden="true" />
                <div><b>{ATTACHMENTS[a].name}</b><small>{ATTACHMENTS[a].hint}</small></div>
                {own ? <button className={on ? 'switch on' : 'switch'} role="switch" aria-checked={on} aria-label={ATTACHMENTS[a].name} onClick={() => { setLoadout({ [a]: !on }); blip('tap') }}><i /></button> : buy(attachmentKey(a), ATTACHMENTS[a].price)}
              </li>
            )
          })}
          <li className={l.mag ? 'on' : undefined}>
            <span className="att-ico mag" aria-hidden="true" />
            <div>
              <b>Magazine</b><small>{l.mag ? `${ATTACHMENTS[MAGS[l.mag - 1]].name}: ${Math.round((MAG_BOOST[l.mag] - 1) * 100)}% more shots.` : 'Standard. Bigger ones are bought one level at a time.'}</small>
              <span className="mag-levels" role="radiogroup" aria-label="Magazine">{[0, 1, 2, 3].map((n) => (
                <button key={n} role="radio" aria-checked={l.mag === n} disabled={n > 0 && !hasAtt(MAGS[n - 1])} onClick={() => { setLoadout({ mag: n }); blip('tap') }}>{n ? ['I', 'II', 'III'][n - 1] : 'Std'}</button>
              ))}</span>
            </div>
            {nextMag ? buy(attachmentKey(nextMag), ATTACHMENTS[nextMag].price, `${['I', 'II', 'III'][MAGS.indexOf(nextMag)]} · ${ATTACHMENTS[nextMag].price}`) : <span className="state on"><Icon n="check" size={15} />All levels</span>}
          </li>
        </ul>
      )}
      {tab === 'secondary' && (
        <ul className="arm-list">{BLADES.map((m) => {
          const on = l.secondary === m
          const own = has(m)
          return (
            <li key={m} {...row(on, own, () => { setLoadout({ secondary: m }); blip('tap') })}>
              <ItemIcon item={m} size={56} />
              <div><b>{ITEMS[m].name}{!ITEM_PRICE[m] && <i className="tag">Free</i>}</b><small>{ITEMS[m].hint}</small><span className="meters"><BladeMeters id={m} /></span></div>
              {state(on, own, m, ITEM_PRICE[m] ?? 0)}
            </li>
          )
        })}</ul>
      )}
      <p className="hint">{tab === 'primary' ? 'Free guns are yours already. Paid ones are bought once and stay yours.' : tab === 'attachments' ? 'Attachments fit whichever gun you carry. The laser shows a red beam and dot, and steadies your aim.' : 'Melee is for close calls: swing with the trigger when someone is right in front of you.'} You have {coins} coins.</p>
    </div>
  )
}

/** The Weapons app on the phone: your loadout with the arm toggle on top, then the armory. */
export function ArmsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const armed = useStore((s) => s.armed)
  const touch = useStore((s) => s.touch)
  const [, force] = useState(0)
  const go = (t: ArmTab) => { lastTab = t; force((n) => n + 1); blip('tap') }
  return (
    <>
      <Bar title="Weapons" />
      <div className="work arms-app">
        <Armory key={lastTab} card={
          <LoadoutCard go={go}>
            <button className={armed ? 'btn on arm-toggle' : 'btn primary arm-toggle'} onClick={() => { toggleArms(); set({ phone: null }) }}>
              <Icon n="rifle" size={20} />{armed ? 'Put weapons away' : 'Arm up'}{!touch && <kbd>X</kbd>}
            </button>
          </LoadoutCard>
        } />
        {!touch && <p className="hint keys"><kbd>X</kbd> arm mode · <kbd>1</kbd><kbd>2</kbd> or <kbd>Q</kbd> switch · <kbd>R</kbd> reload · <kbd>Z</kbd> scope</p>}
      </div>
    </>
  )
}

/** Bottom of the screen in arm mode: primary with its magazine, and the melee weapon. Tap one to switch. */
export function ArmsBar() {
  const l = useLoadout()
  const slot = useStore((s) => s.slot)
  const touch = useStore((s) => s.touch)
  const ammo = useStore((s) => ammoLeft(l.primary, s))
  const full = useStore((s) => magFull(l.primary, s))
  const r = useStore((s) => s.reload)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!r) return
    const t = setInterval(() => tick((n) => n + 1), 50)
    return () => clearInterval(t)
  }, [r])
  const k = r ? Math.min(1, (performance.now() - r.at) / (r.until - r.at)) : 0
  const low = ammo <= Math.ceil(full / 4)
  // On touch screens swap and reload are in the button cluster, so this is just a small readout
  if (touch) return (
    <div className="arms-bar pill" role="status" aria-label="Weapon">
      <ItemIcon item={slot === 'primary' ? l.primary : l.secondary} size={24} />
      {slot === 'primary' ? <span className={`ammo${low ? ' low' : ''}`}>{r ? 'Reloading' : <><b>{ammo}</b>/{full}</>}</span> : <span className="ammo">{ITEMS[l.secondary].name}</span>}
      {r && slot === 'primary' && <i className="reload-bar"><u style={{ width: `${k * 100}%` }} /></i>}
    </div>
  )
  return (
    <div className="arms-bar" role="toolbar" aria-label="Weapons">
      <button aria-pressed={slot === 'primary'} onClick={() => slot !== 'primary' && armWith('primary')}>
        {!touch && <kbd>1</kbd>}<ItemIcon item={l.primary} size={touch ? 28 : 34} />
        <span className={`ammo${low ? ' low' : ''}`}>{r ? 'Reloading' : <><b>{ammo}</b>/{full}</>}</span>
        {r && <i className="reload-bar"><u style={{ width: `${k * 100}%` }} /></i>}
      </button>
      <button aria-pressed={slot === 'secondary'} onClick={() => slot !== 'secondary' && armWith('secondary')}>
        {!touch && <kbd>2</kbd>}<ItemIcon item={l.secondary} size={touch ? 28 : 34} /><span className="ammo">{ITEMS[l.secondary].name.split(' ').pop()}</span>
      </button>
      {!touch && slot === 'primary' && <button className="mini" onClick={reload} disabled={!!r || ammo >= full} title="Reload (R)"><Icon n="flip" size={18} /><kbd>R</kbd></button>}
      {!touch && <kbd className="swap">Q</kbd>}
    </div>
  )
}

/** Arm mode on and off, beside the phone on a computer and in the touch cluster. Hidden in a match, where you are always armed. */
export function ArmButton() {
  const armed = useStore((s) => s.armed)
  const match = useStore(inMatch)
  const touch = useStore((s) => s.touch)
  if (match) return null
  return <button className={[touch ? 'round small' : 'round', 'arm-btn', armed && 'armed'].filter(Boolean).join(' ')} aria-label={armed ? 'Regular mode' : 'Arm mode'} title={armed ? 'Regular mode (X)' : 'Arm mode (X)'} aria-pressed={armed} onClick={toggleArms}><Icon n="rifle" size={touch ? 22 : 26} />{!touch && <kbd>X</kbd>}</button>
}
/** On touch screens, in arm mode: reload and swap. */
export function ReloadButton() {
  const on = useStore((s) => s.armed && s.hold !== null && isBlaster(s.hold))
  const busy = useStore((s) => !!s.reload)
  return on ? <button className="round small" aria-label="Reload" disabled={busy} onClick={reload}><Icon n="flip" size={22} /></button> : null
}
export function SwapButton() {
  const slot = useStore((s) => s.slot)
  const l = useLoadout()
  return <button className="round small" aria-label="Switch weapon" onClick={nextGun}><ItemIcon item={slot === 'primary' ? l.secondary : l.primary} size={26} /></button>
}

const STOCK_BLURB: Partial<Record<StockItem, string>> = {
  kite: 'Its shape, colors and pattern are made for you alone. Now and then a string snaps, so bring a spare. The next one looks different.',
  firework: 'Bursts in a random colour and shape.',
  fountain: 'Fizzes for a few seconds, then shoots a tall fountain of colour for about seven.',
  tent: 'Yours to use again and again. One of each size for each player.',
  tent2: 'Yours to use again and again. One of each size for each player.',
  tent4: 'Yours to use again and again. One of each size for each player.',
  fireStarter: 'Good for ten minutes, at your tent or a friend\'s. After that it lives on firewood from the hill.',
  campChair: 'Yours to use again and again.',
  lantern: 'Burns for good, and is yours to use again and again.',
  kettle: 'Yours to use again and again.',
  sleepingBag: 'Yours to use again and again.',
  fairyLights: 'One for each tent.',
  bunting: 'One for each tent.',
  tentStar: 'One for each tent.',
  puanThrow: 'One for each tent.',
  doorRug: 'One for each tent.',
  flowerPots: 'One pair for each tent.',
  mug: 'Yours to use again and again.',
  teaLeaves: 'Boils in a minute and a half.',
  paperCup: 'Good for one cup.',
  coffeeTable: 'Yours to use again and again. You can have one standing.',
  grinder: 'Yours to use again and again.',
  pourOver: 'Yours to use again and again. The filters come with it.',
  frenchPress: 'Yours to use again and again.',
  mokaPot: 'Yours to use again and again.',
  coffeeBeans: 'You also need a grinder, and a moka pot, or a kettle with a pour over set or a French press.',
  zupui5: `The pot is yours to keep, and filling it up again costs ${POTS.zupui5.refill} coins.`,
  zupui10: `The pot is yours to keep, and filling it up again costs ${POTS.zupui10.refill} coins.`,
  rawChicken: 'Done after two minutes over the flames.',
  rod: 'Stop the needle in the green middle to land a fish. This rod has a narrow one.',
  rod2: 'The green middle to stop the needle in is wider.',
  rod3: 'It has the widest green middle to stop the needle in.',
  scoopNet: 'Works in water up to the chest. No life jacket needed.',
  bucket: `You can use up to ${BUCKETS.bucket.most}, for ${BUCKETS.bucket.most * BUCKETS.bucket.holds} fish.`,
  bigBucket: `You can use one, next to ${BUCKETS.bucket.most} small ones, for ${BUCKETS_FULL} fish in all.`,
  lifeJacket: 'Yours to use again and again.',
  snorkel: 'Yours to use again and again. You need a life jacket to swim out.',
  divingGear: 'The gear is yours to keep and comes with one full tank. You need a life jacket to swim out.',
  gasTank: 'Lasts for three minutes in all, in one dive or several.',
  kayak: 'Yours to use again and again. A life jacket comes with it.',
  kayak2: 'Yours to use again and again. Life jackets come with it.',
  floaty: 'Yours to use again and again. Anchor it, and it waits for you for 10 minutes.',
  floaty2: 'Yours to use again and again. Anchor it, and it waits for you for 10 minutes.',
  floaty4: 'Yours to use again and again. Anchor it, and it waits for you for 10 minutes.',
  bomb: 'A three second fuse, then a big bang, a shock ring and a cloud of glitter. Anyone close jumps.',
}
/** " The first one wilts in 3 days." */
function Wilting({ item }: { item: FlowerItem }) {
  const left = useFresh(item)
  const n = useStore((s) => s.stock[item])
  return left && ` ${n > 1 ? 'The first one' : 'It'} wilts in ${left}.`
}
/** One-time things in the store: fireworks, fountain crackers, bombs and kites, as many as you like. */
export function StockShop({ item }: { item: StockItem }) {
  const mine = useStore(hasTent(item))
  const n = useStore((s) => s.stock[item])
  const coins = useStore((s) => s.coins)
  const price = STOCK[item].price
  return (
    <li>
      <ItemIcon item={item} size={74} />
      <div><b>{ITEMS[item].name}</b><small>{ITEMS[item].hint} {STOCK_BLURB[item]}{STOCK[item].odds > 0 && ' More turn up around the fest now and then.'}</small><small>{n ? `You have ${n}.` : mine ? 'Yours is standing right now.' : 'You have none yet.'}{n > 0 && isFlower(item) && <Wilting item={item} />}</small></div>
      {mine ? <span className="have"><Icon n="check" size={16} />Yours</span>
        : <button className="btn primary" disabled={coins < price || n >= FIREWORK.most} onClick={() => { send({ t: 'buyStock', item }); blip('tap') }}><Icon n="coin" size={16} />Buy 1 · {price}</button>}
    </li>
  )
}

/**
 * Phones in a match: the weapons you carry in a column on the right edge. Tap one to hold it; the gun
 * shows what is left in its magazine and fills up while it reloads.
 */
export function GunDock() {
  const on = useStore((s) => inMatch(s) && !s.war.out.includes(s.myId) && !s.phone)
  const l = useLoadout()
  const slot = useStore((s) => s.slot)
  const ammo = useStore((s) => ammoLeft(l.primary, s))
  const full = useStore((s) => magFull(l.primary, s))
  const r = useStore((s) => s.reload)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!r) return
    const t = setInterval(() => tick((n) => n + 1), 60)
    return () => clearInterval(t)
  }, [r])
  if (!on) return null
  const k = r ? Math.min(1, (performance.now() - r.at) / (r.until - r.at)) : 0
  const low = ammo <= Math.ceil(full / 4)
  return (
    <nav className="gun-dock" aria-label="Weapons">
      <button aria-pressed={slot === 'primary'} aria-label={`${ITEMS[l.primary].name}, ${ammo} of ${full}`} onClick={() => { if (slot !== 'primary') armWith('primary') }}>
        <ItemIcon item={l.primary} size={34} />
        <span className={low ? 'ammo low' : 'ammo'}>{r ? '…' : ammo}</span>
        {r && <i className="fill"><u style={{ height: `${k * 100}%` }} /></i>}
      </button>
      <button aria-pressed={slot === 'secondary'} aria-label={ITEMS[l.secondary].name} onClick={() => { if (slot !== 'secondary') armWith('secondary') }}>
        <ItemIcon item={l.secondary} size={34} />
        <span className="ammo">{ITEMS[l.secondary].name.split(' ').pop()}</span>
      </button>
    </nav>
  )
}
