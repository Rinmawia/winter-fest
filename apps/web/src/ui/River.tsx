import { isFloaty, type Caught, DIVES, type DiveKit, FISH, FISHING, type FishId, type Gear, inZone, needleAt, RARITY, BUCKETS_FULL, BUCKET_IDS, fishPrice, fishWorth, kgText } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { bucketSpace, craftOff, joinBoatLine, letFree, myCraft, needle, openBucket, myStood, reelIn, sellFish, setOff, standRod, takeRod } from '../lib/river.ts'
import { airWith, diveState, goUnder, goUp, isRising, kitNow, restLeft } from '../lib/dive.ts'
import { isMine, setDown, startMove } from '../lib/camp.ts'
import { useAdminWaiting } from '../lib/biz.ts'
import { blip } from '../lib/audio.ts'
import { send } from '../lib/net.ts'
import { orderIn } from '../lib/jobs.ts'
import { serverNow } from '../lib/runtime.ts'
import { type State, set, useStore } from '../lib/store.ts'
import { FloatyBar } from './Floaty.tsx'
import { Icon } from './Icon.tsx'

/** Seconds as on a clock. */
const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
/** What you are doing on the river: the line that is out, the boat or the kayak you sit in, or your place in the line for a boat. */
export function RiverPill() {
  const craft = useStore(myCraft)
  const line = useStore((s) => s.floats[s.myId])
  const hook = useStore((s) => s.hook)
  const stood = useStore(myStood)
  const place = useStore((s) => s.boatLine.indexOf(s.myId))
  const mine = useStore((s) => s.crafts.find((c) => c.held?.id === s.myId))
  const myId = useStore((s) => s.myId)
  const room = useStore(bucketSpace)
  const fish = useStore((s) => s.bucket.length)
  const [, tick] = useState(0)
  const clock = !!craft?.until || !!craft?.startBy || !!mine
  useEffect(() => {
    if (!clock) return
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [clock])
  const now = serverNow()
  // A bite and the line come first, also on the water. How to get off is back as soon as it is in
  if (hook) return <Needle key={hook.since} hook={hook} />
  if (line) return (
    <div className="ride-seat in-tent river-bar floaty-bar" role="group" aria-label="Fishing">
      <span>Waiting for a bite</span>
      <button className="btn" onClick={reelIn}>Reel in</button>
      {!stood && <button className="btn" onClick={standRod}>Stand the rod</button>}
      {room > 0 && <button className="btn" onClick={() => openBucket()}>Bucket {fish}/{room}</button>}
    </div>
  )
  if (craft && isFloaty(craft.kind)) return <FloatyBar craft={craft} />
  if (craft) {
    const steers = craft.crew[0] === myId
    const waits = craft.kind === 'boat' && !craft.until
    return (
      <div className="ride-seat in-tent river-bar" role="group" aria-label={craft.kind === 'boat' ? 'Your boat' : 'Your kayak'}>
        {craft.kind === 'boat' && <span>{waits ? `Leaves in ${left((craft.startBy ?? now) - now)}` : <>Back in <b>{left(craft.until! - now)}</b></>}</span>}
        {waits && steers && <button className="btn primary" onClick={setOff}>Set off</button>}
        {stood?.craft === craft.id && <button className="btn" onClick={takeRod}>Take your rod</button>}
        <button className="btn" onClick={craftOff}>Get out</button>
      </div>
    )
  }
  if (mine) return <div className="ride-seat in-tent river-bar" role="status"><span>Your turn: get in the boat within <b>{left(mine.held!.until - now)}</b></span></div>
  if (place >= 0) return (
    <div className="ride-seat in-tent river-bar" role="group" aria-label="The line for a boat">
      <span>{place ? `${place} ${place === 1 ? 'player' : 'players'} before you` : 'Next in line for a boat'}</span>
      <button className="btn" onClick={() => joinBoatLine(false)}>Leave the line</button>
    </div>
  )
  return null
}

/** The needle that swings after a bite. Stopped in the green middle, the fish is yours. */
function Needle({ hook }: { hook: NonNullable<State['hook']> }) {
  const at = useRef<HTMLElement>(null)
  const touch = useStore((s) => s.touch)
  const { pull, since, stop } = hook
  useEffect(() => {
    let raf = 0
    const draw = () => {
      if (stop === undefined) { needle.shown = performance.now() - since; raf = requestAnimationFrame(draw) }
      if (at.current) at.current.style.left = `${50 + needleAt(pull, stop ?? needle.shown) * 50}%`
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [pull, since, stop])
  const hit = stop !== undefined && inZone(pull, stop)
  return (
    <div className={`needle panel${stop === undefined ? '' : hit ? ' hit' : ' miss'}`} role="group" aria-label="A bite" onPointerDown={reelIn}>
      <p role="status">{stop === undefined ? <><b>A bite!</b> Stop the needle in the green</> : <b>{hit ? 'Got it!' : 'Missed'}</b>}</p>
      <div className="needle-bar"><i className="needle-zone" style={{ width: `${pull.zone * 100}%` }} /><i ref={at} className="needle-pin" /></div>
      <button className="btn primary" onClick={reelIn} disabled={stop !== undefined}>Stop{!touch && <kbd>F</kbd>}</button>
    </div>
  )
}
/** What you just caught, for a few seconds. It leaves the controls alone, and a tap puts it away. */
export function CatchCard() {
  const c = useStore((s) => s.landed)
  const fish = useStore((s) => s.bucket.length)
  useEffect(() => {
    if (!c) return
    const t = setTimeout(() => set({ landed: null }), c.small ? 3000 : FISH[c.fish].rare >= 2 ? 8000 : 5500)
    return () => clearTimeout(t)
  }, [c])
  if (!c) return null
  const kind = FISH[c.fish]
  return (
    <button key={c.key} className={`catch-card panel r${kind.rare}`} onClick={() => set({ landed: null })} aria-live="polite">
      <small>{c.alone ? 'Your rod' : 'You'} caught {/^[AEIOU]/.test(kind.name) ? 'an' : 'a'}</small>
      <span className="catch-pic"><FishPic id={c.fish} /></span>
      <b>{kind.name}</b>
      <span className="catch-facts"><i style={{ color: RARE[kind.rare] }}>{RARITY[kind.rare]}</i><i>{kgText(c.kg)}</i><i><Icon n="coin" size={14} />{fishPrice(c)}</i></span>
      {c.best && <em>Your heaviest so far!</em>}
      <small>{c.kept ? `In your bucket, ${fish} of ${c.room}` : c.room ? 'Your buckets are full, so it went back into the river.' : 'You have no bucket, so it went back into the river.'}</small>
    </button>
  )
}

/** Swimming: what to dive with, and the way down. Under water: how much air is left, and the way up. */
export function DivePill() {
  const swims = useStore((s) => s.zone === 'river')
  const mine = useStore((s) => s.dives[s.myId])
  const touch = useStore((s) => s.touch)
  const gear = useStore((s) => s.stock.divingGear > 0)
  // Counted here and not in a selector, as the seconds of a tank are not in one place
  useStore((s) => `${s.stock.snorkel} ${s.stock.gasTank} ${s.tank} ${s.diveWith}`)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!swims) return
    const t = setInterval(() => tick((n) => n + 1), 200)
    return () => clearInterval(t)
  }, [swims])
  const how = swims ? diveState() : null
  if (!how) return null
  if (how === 'under') {
    const ms = Math.max(0, (mine?.until ?? 0) - serverNow())
    const low = ms <= 10_000
    return (
      <div className={`ride-seat in-tent river-bar dive-bar${low ? ' low' : ''}`} role="group" aria-label="Diving">
        <span>{isRising() ? 'Going up' : <>{mine?.kit === 'gear' ? 'Tank' : 'Air'} <b>{left(ms)}</b></>}<i className="air" aria-hidden="true"><i style={{ width: `${Math.min(100, ms / DIVES[mine?.kit ?? 'breath'].secs / 10)}%` }} /></i></span>
        {!touch && <small><kbd>C</kbd> down <kbd>Space</kbd> up</small>}
        <button className="btn" disabled={isRising()} onClick={goUp}>Surface</button>
      </div>
    )
  }
  const kits = (Object.keys(DIVES) as DiveKit[]).filter((k) => airWith(k) > 0)
  const now = kitNow()
  return (
    <div className="ride-seat in-tent river-bar dive-bar" role="group" aria-label="Diving">
      {kits.length > 1 && <div className="seg" role="group" aria-label="Dive with">{kits.map((k) => <button key={k} aria-pressed={k === now} onClick={() => set({ diveWith: k })}>{k === 'gear' ? 'Gear' : DIVES[k].name}</button>)}</div>}
      {gear && !kits.includes('gear') && <button className="btn" onClick={() => orderIn('river', ['gasTank'])}>New gas tank</button>}
      <button className="btn primary" disabled={how !== 'dive'} onClick={goUnder}>{how === 'shallow' ? 'Too shallow to dive' : how === 'rest' ? `Catch your breath ${Math.ceil(restLeft() / 1000)}` : <>Dive · {left(airWith(now) * 1000)}{!touch && <kbd>C</kbd>}</>}</button>
    </div>
  )
}

/** A fish from the side, in its own colors. */
export function FishPic({ id }: { id: FishId }) {
  const f = FISH[id]
  const g = `fish-${id}`
  const crab = id === 'crab' || id === 'redCrab'
  const shrimp = id === 'prawn' || id === 'shrimp'
  // Eels are long and low, and the others round
  const h = 13 / Math.max(0.8, f.long)
  const [top, low] = [16 - h, 16 + h * 0.85]
  return (
    <svg viewBox="0 0 64 32" width="64" height="32" aria-hidden="true">
      <defs><linearGradient id={g} x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stopColor={f.c} /><stop offset=".85" stopColor={f.b} /></linearGradient></defs>
      {crab ? <>
        <path d="M20 20l-9 1-3 6M21 23l-7 3-1 4M44 20l9 1 3 6M43 23l7 3 1 4M20 16L11 12M44 16l9-4" stroke={f.f} strokeWidth="2" fill="none" strokeLinejoin="round" />
        <path d="M12 13C6 13 5 6 9 3c0 3 2 4 5 3 1 3 0 6-2 7zM52 13c6 0 7-7 3-10 0 3-2 4-5 3-1 3 0 6 2 7z" fill={f.c} /><path d="M18 18C18 10 25 9 32 9s14 1 14 9c0 7-7 10-14 10s-14-3-14-10z" fill={`url(#${g})`} />
        {[27, 37].map((x) => <g key={x}><path d={`M${x} 11V7`} stroke={f.f} strokeWidth="1.4" /><circle cx={x} cy="6" r="1.8" fill="#101418" /></g>)}
      </> : shrimp ? <>
        <path d="M10 22C8 12 20 8 32 10s18 6 20 14c-8-4-14-3-20 0s-16 5-22-2z" fill={`url(#${g})`} />
        <path d="M12 14C8 8 4 7 1 8M12 15C7 12 4 13 1 16" stroke={f.f} strokeWidth="1" fill="none" /><path d="M18 24l-3 6M24 25l-1 6M30 24l2 6M52 24l9-3-4 8z" stroke={f.f} strokeWidth="1.8" fill={f.f} />
      </> : <>
        <path d={`M46 16L62 ${16 - h * 0.8}Q57 16 62 ${16 + h * 0.8}z`} fill={f.f} />
        <path d={`M22 ${top + 1.5}Q32 ${top - h * 0.55} 42 ${top + h * 0.6}zM24 ${low - 1}Q30 ${low + h * 0.5} 36 ${low - h * 0.35}z`} fill={f.f} />
        <path d={`M2 17Q16 ${top - 1} 32 ${top + 1}T52 16Q40 ${low} 28 ${low}T2 17z`} fill={`url(#${g})`} />
        <path d="M17 11q3 5 0 10" stroke="#00000040" strokeWidth="1.2" fill="none" />
      </>}
      {!crab && <><circle cx={shrimp ? 14 : 9} cy="15" r="1.9" fill="#fff" /><circle cx={shrimp ? 14 : 9} cy="15" r="1.1" fill="#101418" /></>}
    </svg>
  )
}
const RARE = ['#9fb4c0', '#5fc58f', '#7fa8ff', '#ffc94a']
/** `worth` shows what the Store pays for it. */
export const Fish = ({ f, worth }: { f: Pick<Caught, 'fish' | 'kg'>; worth?: boolean }) => (
  <><FishPic id={f.fish} /><div><b>{FISH[f.fish].name}</b><small><i style={{ color: RARE[FISH[f.fish].rare] }}>{RARITY[FISH[f.fish].rare]}</i> · {kgText(f.kg)}{worth && ` · ${fishPrice(f)} coins`}</small></div></>
)
/** What swims in your buckets, or in one of somebody else that stands there. */
export function Bucket({ id }: { id?: number }) {
  const stands = useStore((s) => s.gear.find((g) => g.id === id))
  if (id !== undefined && !stands) return <p>This bucket was picked up.</p>
  return stands && !isMine(stands) ? <Theirs g={stands} /> : <Mine g={stands} />
}
function Theirs({ g }: { g: Gear }) {
  const fish = g.fish ?? []
  const admin = useAdminWaiting((s) => !!s)
  const [sure, setSure] = useState(false)
  const pick = () => {
    if (!sure) return setSure(true)
    send({ t: 'gearUp', id: g.id })
    blip('tap')
    set({ modal: null })
  }
  return (
    <>
      <p className="hint">{fish.length ? `${g.name} caught ${fish.length === 1 ? 'this one' : `these ${fish.length}`}.` : `${g.name}'s bucket is still empty.`}</p>
      {admin && <button className="btn danger" onClick={pick}>{sure ? 'Tap again to pick it up' : `Pick up ${g.name}'s bucket`}</button>}
      <ul className="guns fish-list">{fish.map((f) => <li key={f.id}><Fish f={f} /></li>)}</ul>
    </>
  )
}
function Mine({ g }: { g?: Gear }) {
  const fish = useStore((s) => s.bucket)
  const stock = useStore((s) => s.stock)
  const camping = useStore((s) => s.zone === 'river')
  const room = useStore(bucketSpace)
  const best = fish.reduce<Caught | null>((a, f) => (!a || f.kg > a.kg ? f : a), null)
  if (!room && !fish.length) return <><p>You have no bucket yet. With one you keep the fish you catch at the Riverside.</p><button className="btn primary" onClick={() => orderIn('river', ['bucket'])}><Icon n="bag" size={18} />Order a bucket</button></>
  return (
    <>
      <p className="hint">{fish.length} of {room} fish{best ? `. The heaviest is a ${FISH[best.fish].name.toLowerCase()} of ${kgText(best.kg)}` : ''}. {!fish.length ? 'Cast a line at the Riverside, or scoop in the shallows.' : fish.length >= room ? (room < BUCKETS_FULL ? 'It is full: let some go, or get another bucket.' : 'It is full: let some go to keep new ones.') : ''}</p>
      {fish.length > 0 && <p className="hint">Roast one over a burning bonfire from its menu, or sell it at the counter beside the dock or at the Store, under Riverside.</p>}
      {g ? <button className="btn" onClick={() => startMove(g.kind, g.id)}>Move or pick up the bucket</button>
        : camping && BUCKET_IDS.filter((b) => stock[b] > 0).map((b) => <button key={b} className="btn" onClick={() => { set({ modal: null }); setDown(b) }}>Set {b === 'bucket' ? 'it' : 'the big one'} down for all to see</button>)}
      <ul className="guns fish-list">
        {fish.map((f) => (
          <li key={f.id}><Fish f={f} worth />
            <button className="btn" aria-label={`Let the ${FISH[f.fish].name} go`} onClick={() => letFree(f)}>Let go</button></li>
        ))}
      </ul>
    </>
  )
}
/** In the Store, on the Riverside shelf, and at the counter beside the dock (`stand`): the fish in your buckets and what they pay for them. */
export function FishBuyer({ stand }: { stand?: boolean }) {
  const fish = useStore((s) => s.bucket)
  const again = useStore((s) => s.fishSellAt)
  // One sale takes everything at once, so what they would rather keep is picked first
  const [keep, setKeep] = useState<ReadonlySet<number>>(new Set())
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    setNow(serverNow())
    const t = setInterval(() => setNow(serverNow()), 1000)
    return () => clearInterval(t)
  }, [again])
  const wait = Math.max(0, again - now)
  const sold = fish.filter((f) => !keep.has(f.id))
  const mins = FISHING.sellMs / 60_000
  return (
    <>
      {!stand && <h3 className="desk-h">Sell your fish</h3>}
      <p className="hint">{fish.length ? `Rare and heavy ones pay more. Sell as many as you like at once, then you can sell again after ${mins} minutes, here or ${stand ? 'at the Store' : 'at the counter beside the dock'}.` : `You have no fish to sell. Catch some ${stand ? 'in the river' : 'at the Riverside'} and bring them here in your bucket. You can sell every ${mins} minutes.`}</p>
      {wait > 0 && <p>You can sell fish again in {left(wait)}.</p>}
      {fish.length > 0 && <>
        {!wait && <button className="btn primary" disabled={!sold.length} onClick={() => sellFish(sold.map((f) => f.id))}><Icon n="coin" size={16} />{sold.length ? `Sell ${sold.length === fish.length ? (fish.length > 1 ? `all ${fish.length}` : 'it') : `${sold.length} of ${fish.length}`} · ${fishWorth(sold)} coins` : 'Pick a fish to sell'}</button>}
        <ul className="guns fish-list">{fish.map((f) => {
          const kept = keep.has(f.id)
          return (
            <li key={f.id}><Fish f={f} worth />
              {!wait && <button className="btn" aria-pressed={kept} aria-label={`Keep the ${FISH[f.fish].name}`} onClick={() => setKeep((k) => { const n = new Set(k); if (!n.delete(f.id)) n.add(f.id); return n })}>{kept ? 'Kept' : 'Keep'}</button>}</li>
          )
        })}</ul>
        {!stand && <h3 className="desk-h">Gear</h3>}
      </>}
    </>
  )
}
