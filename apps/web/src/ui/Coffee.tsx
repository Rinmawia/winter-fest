import { COFFEE, COFFEE_GEAR, type Brew, type CoffeeGear, ITEMS, METHODS, type Method, STEPS, type Step, type Table, inGreen, isTable, needsFor, readyAt, stepOf, tasteOf } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { isMine, pourCoffee, setOut, startMove } from '../lib/camp.ts'
import { orderIn } from '../lib/jobs.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
import { ItemIcon } from './Icon.tsx'

const toStore = () => orderIn('camping')
const secs = (ms: number) => `${Math.max(1, Math.ceil(ms / 1000))} s`
const list = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0])
const THE: Record<CoffeeGear, string> = { kettle: 'a kettle', grinder: 'a grinder', pourOver: 'a pour over set', frenchPress: 'a French press', mokaPot: 'a moka pot' }

/** The coffee from the side while it is made. `k` is how far the step at hand is, from 0 to 1. */
function Picture({ brew, k }: { brew: Brew; k: number }) {
  const step = stepOf(brew)
  const key = step?.key
  if (brew.how === 'mokaPot' && key !== 'grind') {
    const open = key === 'base' || key === 'level'
    const water = key === 'base' ? k : 0.75
    const coffee = brew.cups ? brew.cups / COFFEE.cups : key === 'rise' ? k : 0
    const lift = key === 'screw' ? 12 * (1 - k) : 0
    return (
      <svg className="brew-pic" viewBox="0 0 200 120" aria-hidden="true">
        <rect x="10" y="114" width="180" height="5" rx="2.500" fill="#b98a55" />
        {key === 'rise' && <g className="flame" fill="#5b9bff"><path d="M84 114l5-9 5 9zM95 114l5-11 5 11zM106 114l5-9 5 9z" /></g>}
        <g transform={`translate(0 ${key === 'rise' ? -10 : 0})`}>
          <path d="M78 74h44l8 40H70z" fill="#aab4be" />
          {/* The water shows through, up to the valve */}
          <clipPath id="moka"><path d="M80 77h40l7 34H73z" /></clipPath>
          {(key === 'base' || key === 'level') && <><path d="M80 77h40l7 34H73z" fill="#41505c" /><rect clipPath="url(#moka)" x="70" y={111 - 34 * water} width="60" height="40" fill="#8fd0ea" /></>}
          <circle cx="120" cy="86" r="3" fill="#c9a24a" />
          {key === 'level' && <><path d="M82 66h36v10H82z" fill="#c9d2da" /><path d={`M84 ${67 - 7 * (1 - k)}q16 ${-8 * (1 - k)} 32 ${7 * (1 - k)}v5H84z`} fill="#6b4024" /></>}
          {!open && <g transform={`translate(0 ${-lift})`}>
            <path d="M126 26h18l-7 34" stroke="#2f3a46" strokeWidth="6" fill="none" strokeLinejoin="round" />
            <path d="M68 24l-8-6h12zM68 20h64l-10 50H78z" fill="#c9d2da" />
            <clipPath id="top"><path d="M73 25h54l-8 41H81z" /></clipPath>
            <path d="M73 25h54l-8 41H81z" fill="#41505c" />
            {coffee > 0 && <rect clipPath="url(#top)" x="70" y={66 - 34 * coffee} width="60" height="40" fill="#5a3018" />}
            <path d="M98 66V36h4v30z" fill="#aab4be" />
            {key === 'rise' && k > 0 && <path d="M100 36q-9-3-11 9M100 36q9-3 11 9" stroke="#8a5230" strokeWidth="3" fill="none" strokeLinecap="round" />}
            <path d="M70 20q30-10 60 0z" fill="#aab4be" /><circle cx="100" cy="11" r="5" fill="#2f3a46" />
            <rect x="76" y="68" width="48" height="7" rx="2" fill="#7f8b96" /><path d={`M${80 + 34 * k} 68v7`} stroke="#eef3f6" strokeWidth="2" />
          </g>}
        </g>
      </svg>
    )
  }
  if (key === 'boil' || key === 'grind') return (
    <svg className="brew-pic" viewBox="0 0 200 120" aria-hidden="true">
      <rect x="10" y="108" width="180" height="5" rx="2.500" fill="#b98a55" />
      {brew.how !== 'mokaPot' && <g transform="translate(28 38)"><path d="M12 22a26 24 0 0 1 44 0" stroke="#9aa6b2" strokeWidth="4" fill="none" /><path d="M60 36l18-12-3 14-13 10z" fill="#2f7f86" /><path d="M4 60C0 38 12 22 34 22s34 16 30 38z" fill="#2f7f86" /><circle cx="34" cy="21" r="5" fill="#2f3a46" /><path d="M10 64h48M20 64l-6 6M48 64l6 6" stroke="#c9d2da" strokeWidth="3" />{brew.hot > 0 && <g className="flame" fill="#5b9bff"><path d="M24 69l4-8 4 8zM34 69l4-8 4 8z" /></g>}</g>}
      <g transform={`translate(${brew.how === 'mokaPot' ? 74 : 122} 30)`}><rect x="4" y="38" width="44" height="40" rx="3" fill="#8a5a34" /><rect x="12" y="54" width="28" height="16" rx="2" fill="#6b4024" /><circle cx="26" cy="62" r="2.500" fill="#e2c277" /><path d="M8 38c0-14 8-20 18-20s18 6 18 20z" fill="#c9a24a" /><g style={{ transform: `rotate(${k * 1080}deg)`, transformOrigin: '26px 16px' }}><path d="M26 16h26" stroke="#c9d2da" strokeWidth="4" strokeLinecap="round" /><circle cx="52" cy="16" r="5" fill="#5a3520" /></g></g>
    </svg>
  )
  const pouring = step?.act === 'hold' && key !== 'press' && k > 0
  const stream = (x: number, to: number) => pouring && <path d={`M${x + 46} 4q-34-4-46 14V${to}`} stroke="#9fd8ee" strokeWidth="4" fill="none" strokeLinecap="round" />
  if (brew.how === 'pourOver') {
    const full = brew.cups ? brew.cups / COFFEE.cups : key === 'pour' ? 0.1 + 0.7 * k : key === 'bloom' ? 0.08 * k : 0
    const wet = brew.step > 3 || (key === 'bloom' && k > 0)
    const water = key === 'pour' ? k : key === 'bloom' ? k * 0.35 : 0
    return (
      <svg className="brew-pic" viewBox="0 0 200 120" aria-hidden="true">
        <rect x="10" y="114" width="180" height="5" rx="2.500" fill="#b98a55" />
        <clipPath id="jug"><path d="M88 68h24c2 8 20 14 20 32 0 10-6 14-14 14H82c-8 0-14-4-14-14 0-18 18-24 20-32z" /></clipPath>
        <g clipPath="url(#jug)"><rect x="60" y="60" width="80" height="60" fill="#cfe6ee" opacity=".55" /><rect x="60" y={114 - 38 * full} width="80" height="60" fill="#4a2a18" /></g>
        <rect x="80" y="60" width="40" height="8" rx="3" fill="#8a5a34" />
        <path d="M62 18h76L112 60H88z" fill="#f7f5f0" />
        <path d="M71 24h58l-20 32H91z" fill="#e6d6b4" />
        {brew.step > 2 && <path d="M81 40h38l-10 16H91z" fill={wet ? '#3b2013' : '#7a4a2a'} />}
        {water > 0 && <path d={`M${81 - 9 * water} ${40 - 14 * water}h${38 + 18 * water}L119 40H81z`} fill="#6b3d22" opacity=".85" />}
        {stream(100, 34)}
      </svg>
    )
  }
  const full = brew.cups ? brew.cups / COFFEE.cups : key === 'fill' ? 0.12 + 0.88 * k : 1
  const down = brew.cups ? 1 : key === 'press' ? k : 0
  const lid = key !== 'fill'
  return (
    <svg className="brew-pic" viewBox="0 0 200 120" aria-hidden="true">
      <rect x="10" y="114" width="180" height="5" rx="2.500" fill="#b98a55" />
      <path d="M126 50h16q6 0 6 6v36q0 6-6 6h-16" stroke="#2f3a46" strokeWidth="6" fill="none" />
      <rect x="74" y="36" width="52" height="78" rx="4" fill="#cfe6ee" opacity=".55" />
      <rect x="76" y={112 - 62 * full} width="48" height={62 * full} rx="2" fill={key === 'fill' && k < 0.05 ? '#7a4a2a' : '#4a2a18'} />
      {key === 'stir' && <g style={{ transform: `rotate(${Math.sin(k * 31) * 12}deg)`, transformOrigin: '100px 40px' }}><path d="M100 8v72" stroke="#d9b45a" strokeWidth="4" strokeLinecap="round" /><ellipse cx="100" cy="82" rx="6" ry="10" fill="#d9b45a" /></g>}
      {lid && key !== 'stir' && <><path d={`M100 ${6 + 22 * down}V${52 + 52 * down}`} stroke="#c9d2da" strokeWidth="3" /><rect x="77" y={50 + 52 * down} width="46" height="5" rx="2" fill="#c9d2da" /><circle cx="100" cy={6 + 22 * down} r="6" fill="#2f3a46" /><path d="M72 38q28-14 56 0z" fill="#c9d2da" /></>}
      <path d="M73 46h54M73 80h54M73 112h54" stroke="#c9d2da" strokeWidth="3" />
      {stream(100, 60)}
    </svg>
  )
}

/** Held down it fills up, and let go it is done. With the keyboard, Space or Enter. */
function Hold({ step, onLevel, onDone }: { step: Step; onLevel: (k: number) => void; onDone: (at: number) => void }) {
  const from = useRef(0)
  const raf = useRef(0)
  /** What the bar showed last, which is what counts, also on a slow phone. */
  const shown = useRef(0)
  const fns = useRef({ onLevel, onDone })
  fns.current = { onLevel, onDone }
  const level = () => Math.min(1, (performance.now() - from.current) / 1000 / step.secs!)
  const end = () => {
    if (!from.current) return
    const k = shown.current
    from.current = 0
    cancelAnimationFrame(raf.current)
    // A mere tap does not count
    if (k < 0.06) return fns.current.onLevel(0)
    fns.current.onDone(k)
  }
  const start = () => {
    if (from.current) return
    from.current = performance.now()
    shown.current = 0
    let sound = 0
    const draw = () => {
      const k = (shown.current = level())
      fns.current.onLevel(k)
      if (performance.now() - sound > 180) { sound = performance.now(); blip('hush') }
      if (k >= 1) return end()
      raf.current = requestAnimationFrame(draw)
    }
    draw()
  }
  useEffect(() => () => { from.current = 0; cancelAnimationFrame(raf.current) }, [])
  const press = (e: React.KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  return (
    <button className="btn primary brew-hold" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); start() }} onPointerUp={end} onPointerCancel={end} onBlur={end}
      onKeyDown={(e) => { if (press(e)) { e.preventDefault(); if (!e.repeat) start() } }} onKeyUp={(e) => { if (press(e)) { e.preventDefault(); end() } }}>{step.button}</button>
  )
}

/** The step at hand, with its picture, and all of them below. */
function Brewing({ g, brew }: { g: Table; brew: Brew }) {
  const [k, setK] = useState(0)
  const [said, setSaid] = useState('')
  /** The step that was sent and is not back yet. */
  const [sent, setSent] = useState(-1)
  const steps = STEPS[brew.how]
  const s = stepOf(brew)
  useEffect(() => setK(0), [brew.step])
  useEffect(() => {
    if (sent < 0) return
    // Lost on the way: it can be done again
    const t = setTimeout(() => { setSent(-1); setK(0) }, 3000)
    return () => clearTimeout(t)
  }, [sent])
  if (!s) return null
  const now = serverNow()
  const wait = readyAt(brew) - now
  // The step before this one still does its part
  const before = brew.next > now ? steps[brew.step - 1] : undefined
  const turns = Math.round(k * (s.turns ?? 1))
  const done = (at: number) => {
    if (sent === brew.step) return
    setSent(brew.step)
    send({ t: 'coffee', id: g.id, do: 'step', step: brew.step, at })
    const ok = inGreen(s, at)
    blip(ok ? 'good' : 'bonk')
    setSaid(!s.zone ? '' : ok ? 'Just right!' : at < s.zone[0] ? 'A little too short, but it will do.' : 'A little too far, but it will do.')
  }
  const turn = () => {
    if (sent === brew.step) return
    blip('rustle')
    setK((turns + 1) / s.turns!)
    if (turns + 1 >= s.turns!) done(1)
  }
  return (
    <section>
      <Picture brew={brew} k={k} />
      <header><div aria-live="polite"><b>{before ? `${before.waiting}, ${secs(wait)}` : wait > 0 ? `The water is hot in ${secs(wait)}` : `Step ${brew.step + 1} of ${steps.length}: ${s.name}`}</b><small>{said && `${said} `}{wait > 0 ? `Next: ${s.name.toLowerCase()}.` : s.say}</small></div></header>
      {s.act !== 'tap' && wait <= 0 && <div className="brew-bar" role="progressbar" aria-label={s.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)}><i className="level" style={{ width: `${k * 100}%` }} />{s.zone && <i className="green" style={{ left: `${s.zone[0] * 100}%`, width: `${(s.zone[1] - s.zone[0]) * 100}%` }} />}</div>}
      <div className="camp-row">
        {wait > 0 ? <button className="btn primary" disabled>{s.button}</button>
          : s.act === 'hold' ? <Hold key={brew.step} step={s} onLevel={setK} onDone={done} />
          : <button className="btn primary brew-hold" onClick={s.act === 'turn' ? turn : () => done(1)}>{s.button}{s.turns ? ` · ${turns}/${s.turns}` : ''}</button>}
      </div>
      <ol className="recipe">{steps.map((x, i) => <li key={x.key} className={i < brew.step ? 'done' : i === brew.step ? 'now' : ''} aria-current={i === brew.step ? 'step' : undefined}><i>{i < brew.step ? '✓' : i + 1}</i><span>{x.name}</span></li>)}</ol>
    </section>
  )
}

/** A finished coffee: how it turned out, and a cup for whoever has one. */
function Pour({ g, brew, mine }: { g: Table; brew: Brew; mine: boolean }) {
  const stock = useStore((s) => s.stock)
  const wait = brew.next - serverNow()
  const last = STEPS[brew.how].at(-1)!
  const fill = (into: 'mug' | 'paperCup') => { pourCoffee(g, into); set({ modal: null }) }
  return (
    <section>
      <Picture brew={brew} k={0} />
      <header><div aria-live="polite"><b>{wait > 0 ? `${last.waiting}, ${secs(wait)}` : `The coffee is ready, and it is ${tasteOf(brew)}`}</b><small>{METHODS[brew.how]}, {brew.cups} of {COFFEE.cups} cups left. Anybody with a mug or a disposable cup may have some.</small></div></header>
      <div className="camp-row">
        {stock.mug > 0 && <button className="btn primary" disabled={wait > 0} onClick={() => fill('mug')}>Fill your mug</button>}
        {stock.paperCup > 0 && <button className="btn primary" disabled={wait > 0} onClick={() => fill('paperCup')}>Fill a disposable cup</button>}
        {!stock.mug && !stock.paperCup && <button className="btn primary" onClick={toStore}>Get a mug or cups</button>}
        {mine && <Toss g={g} />}
      </div>
    </section>
  )
}
const Toss = ({ g }: { g: Table }) => <button className="btn" onClick={() => { send({ t: 'coffee', id: g.id, do: 'toss' }); blip('splat') }}>Pour it away</button>

/** At a coffee table: making coffee step by step, a cup of it, and the gear that stands there. */
export function CoffeeMenu({ id }: { id: number }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t) }, [])
  const g = useStore((s) => s.gear.filter(isTable).find((x) => x.id === id))
  const stock = useStore((s) => s.stock)
  if (!g) return null
  const mine = isMine(g)
  const { on, brew } = g.coffee
  const busy = (x: CoffeeGear) => !!brew && needsFor(brew.how).includes(x)
  const start = (how: Method) => {
    const missing = needsFor(how).filter((x) => !on.includes(x))
    const bag = missing.filter((x) => stock[x] > 0)
    const buy = [...missing.filter((x) => !stock[x]).map((x) => THE[x]), ...(stock.coffeeBeans ? [] : ['coffee beans'])]
    return (
      <li key={how}><ItemIcon item={how} size={40} /><span>{METHODS[how]}<small>{buy.length ? `You still need ${list(buy)}.` : bag.length ? `Put ${list(bag.map((x) => THE[x]))} on the table first.` : `${STEPS[how].length} steps, ${COFFEE.cups} cups`}</small></span>
        {buy.length ? <button className="btn" aria-label={`Get what you need for ${METHODS[how]}`} onClick={toStore}>Get it</button>
          : bag.length ? <button className="btn" aria-label={`Put what ${METHODS[how]} needs on the table`} onClick={() => bag.forEach((x) => setOut(g, x))}>Set out</button>
          : <button className="btn primary" aria-label={`Make ${METHODS[how]}`} onClick={() => { send({ t: 'coffee', id, do: 'start', how }); blip('tap') }}>Make it</button>}
      </li>
    )
  }
  return (
    <div className="camp">
      {brew?.cups ? <Pour g={g} brew={brew} mine={mine} />
        : !mine ? <section><header><ItemIcon item="coffeeTable" size={44} /><div><b>{g.name}&apos;s coffee table</b><small>{brew ? `${g.name} is making coffee. Once it is ready, anybody with a mug or a cup may have some.` : on.length ? `On it: ${list(on.map((x) => THE[x]))}. No coffee right now.` : 'Nothing stands on it yet.'}</small></div></header></section>
        : brew ? <><Brewing g={g} brew={brew} /><div className="camp-row"><Toss g={g} /></div></>
        : <section>
          <header><ItemIcon item="coffeeBeans" size={44} /><div><b>Make coffee</b><small>One bag of beans makes {COFFEE.cups} cups. {stock.coffeeBeans ? `You have ${stock.coffeeBeans}.` : 'You have none yet.'}</small></div></header>
          <ul className="mats">{(Object.keys(METHODS) as Method[]).map(start)}</ul>
        </section>}
      {mine && <>
        <section>
          <header><ItemIcon item="coffeeTable" size={44} /><div><b>On your table</b><small>Everybody who comes by can see your gear.</small></div></header>
          <ul className="mats">{COFFEE_GEAR.map((x) => (
            <li key={x}><ItemIcon item={x} size={34} /><span>{ITEMS[x].name}</span>
              {on.includes(x) ? <button className="btn" disabled={busy(x)} aria-label={`Take back: ${ITEMS[x].name}`} onClick={() => { send({ t: 'coffeeSet', id, item: x, on: false }); blip('tap') }}>{busy(x) ? 'In use' : 'Take back'}</button>
                : stock[x] > 0 ? <button className="btn primary" aria-label={`Put on the table: ${ITEMS[x].name}`} onClick={() => setOut(g, x)}>Put on</button>
                : <button className="btn" aria-label={`Get: ${ITEMS[x].name}`} onClick={toStore}>Get one</button>}
            </li>
          ))}</ul>
        </section>
        <div className="camp-row"><button className="btn" onClick={() => startMove(g.kind, g.id)}>Move or pick up the table</button></div>
      </>}
    </div>
  )
}
