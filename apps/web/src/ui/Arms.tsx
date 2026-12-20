import { cleanLoadout, ATTACHMENTS, type AttachmentId, BLASTERS, FIREWORK, FREE_GUNS, ITEMS, ITEM_PRICE, type ItemId, MAG_BOOST, MELEE, attachmentKey, isBlaster, magOf, STOCK, type StockItem } from '@winter-fest/shared'
import { useEffect, useMemo, useState } from 'react'
import { ammoLeft, armWith, inMatch, magFull, nextGun, reload, setLoadout, toggleArms } from '../lib/actions.ts'
import { blip } from '../lib/audio.ts'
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
export function Armory() {
  const owned = useStore((s) => s.owned)
  const l = useLoadout()
  const buy = useSure()
  const has = (k: string) => !ITEM_PRICE[k as ItemId] || owned.includes(k)
  const hasAtt = (a: AttachmentId) => owned.includes(attachmentKey(a))
  const nextMag = MAGS.find((a) => !hasAtt(a))
  return (
    <div className="armory">
      <section>
        <h3><Icon n="rifle" size={18} />Primary <small>guns, with attachments</small></h3>
        <ul className="arm-list">{GUNS.map((g) => {
          const b = BLASTERS[g]!
          const on = l.primary === g
          return (
            <li key={g} className={on ? 'on' : undefined}>
              <ItemIcon item={g} size={56} />
              <div><b>{ITEMS[g].name}</b><small>{KIND[b.kind]}{b.scope ? `, ${b.scope}x scope` : ''}{FREE_GUNS.includes(g) ? ', free' : ''}</small><span className="meters"><GunMeters id={g} mag={l.mag} /></span></div>
              {has(g) ? <button className={on ? 'btn on' : 'btn primary'} disabled={on} onClick={() => { setLoadout({ primary: g }); blip('tap') }}>{on ? 'Equipped' : 'Equip'}</button> : buy(g, ITEM_PRICE[g]!)}
            </li>
          )
        })}</ul>
      </section>
      <section>
        <h3><Icon n="scope" size={18} />Attachments <small>fit whichever primary you carry</small></h3>
        <ul className="arm-list atts">
          {(['laser', 'suppressor'] as const).map((a) => {
            const on = l[a]
            return (
              <li key={a} className={on ? 'on' : undefined}>
                <span className={`att-ico ${a}`} aria-hidden="true" />
                <div><b>{ATTACHMENTS[a].name}</b><small>{ATTACHMENTS[a].hint}</small></div>
                {hasAtt(a) ? <button className={on ? 'btn on' : 'btn primary'} aria-pressed={on} onClick={() => { setLoadout({ [a]: !on }); blip('tap') }}>{on ? 'On' : 'Off'}</button> : buy(attachmentKey(a), ATTACHMENTS[a].price)}
              </li>
            )
          })}
          <li className={l.mag ? 'on' : undefined}>
            <span className="att-ico mag" aria-hidden="true" />
            <div>
              <b>Magazine</b><small>{l.mag ? `${ATTACHMENTS[MAGS[l.mag - 1]].name}: ${Math.round((MAG_BOOST[l.mag] - 1) * 100)}% more shots.` : 'Standard. Upgrade one level at a time.'}</small>
              <span className="mag-levels" role="radiogroup" aria-label="Magazine">{[0, 1, 2, 3].map((n) => (
                <button key={n} role="radio" aria-checked={l.mag === n} disabled={n > 0 && !hasAtt(MAGS[n - 1])} onClick={() => { setLoadout({ mag: n }); blip('tap') }}>{n ? ['I', 'II', 'III'][n - 1] : 'Std'}</button>
              ))}</span>
            </div>
            {nextMag ? buy(attachmentKey(nextMag), ATTACHMENTS[nextMag].price, `${['I', 'II', 'III'][MAGS.indexOf(nextMag)]} · ${ATTACHMENTS[nextMag].price}`) : <span className="have"><Icon n="check" size={16} />All levels</span>}
          </li>
        </ul>
      </section>
      <section>
        <h3><Icon n="shield" size={18} />Secondary <small>melee, for close calls</small></h3>
        <ul className="arm-list">{BLADES.map((m) => {
          const on = l.secondary === m
          return (
            <li key={m} className={on ? 'on' : undefined}>
              <ItemIcon item={m} size={56} />
              <div><b>{ITEMS[m].name}</b><small>{ITEMS[m].hint}</small><span className="meters"><BladeMeters id={m} /></span></div>
              {has(m) ? <button className={on ? 'btn on' : 'btn primary'} disabled={on} onClick={() => { setLoadout({ secondary: m }); blip('tap') }}>{on ? 'Equipped' : 'Equip'}</button> : buy(m, ITEM_PRICE[m]!)}
            </li>
          )
        })}</ul>
      </section>
      <p className="hint">Free for everyone: the Pocket pistol, Gel rifle, Longshot and Foam knife. Paid guns, the bat, the sword and every attachment are bought once with coins and stay yours. Press X (or the arm button) for arm mode anywhere at the fest; in a match, Q or 1 and 2 switch between primary and secondary, and R reloads.</p>
    </div>
  )
}

/** The Weapons app on the phone. */
export function ArmsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const armed = useStore((s) => s.armed)
  return (
    <>
      <Bar title="Weapons" />
      <div className="work arms-app">
        <button className={armed ? 'btn on grow' : 'btn primary grow'} onClick={() => { toggleArms(); set({ phone: null }) }}>{armed ? 'Back to regular mode' : 'Arm up'}</button>
        <Armory />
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
  return <button className={touch ? 'round small' : 'round'} aria-label={armed ? 'Regular mode' : 'Arm mode'} title={armed ? 'Regular mode (X)' : 'Arm mode (X)'} aria-pressed={armed} onClick={toggleArms}><Icon n={armed ? 'hanger' : 'rifle'} size={touch ? 22 : 26} />{!touch && <kbd>X</kbd>}</button>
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

const STOCK_BLURB: Record<StockItem, string> = {
  firework: 'Bursts in a random colour and shape.',
  fountain: 'Fizzes for a few seconds, then shoots a tall fountain of colour for about seven.',
  bomb: 'A three second fuse, then a big bang, a shock ring and a cloud of glitter. Anyone close jumps.',
}
/** One-time things in the store: fireworks, fountain crackers and bombs, as many as you like. */
export function StockShop({ item }: { item: StockItem }) {
  const n = useStore((s) => s.stock[item])
  const coins = useStore((s) => s.coins)
  const price = STOCK[item].price
  return (
    <li>
      <ItemIcon item={item} size={74} />
      <div><b>{ITEMS[item].name}</b><small>{ITEMS[item].hint} {STOCK_BLURB[item]} More turn up around the fest now and then.</small><small>{n ? `You have ${n}.` : 'You have none yet.'}</small></div>
      <button className="btn primary" disabled={coins < price || n >= FIREWORK.most} onClick={() => { send({ t: 'buyStock', item }); blip('tap') }}><Icon n="coin" size={16} />Buy 1 · {price}</button>
    </li>
  )
}
