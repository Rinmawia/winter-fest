import {
  type AvatarLook, CARNIVAL_GAMES, type CarnivalGame, DEFAULT_LOOK, ITEMS, OUTFIT_SLOTS, PETS, PET_IDS, PET_MAX, type PetId, type PetKind, SPIN_MS, SPIN_PRIZES, petKey, sanitizeLook,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { saveOutfit, spinText, startCarnival, toggleContact, togglePet, wearOutfit, winCarnival } from '../lib/fun.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { unlock } from '../lib/shop.ts'
import { get, hueOf, set, toast, useStore } from '../lib/store.ts'
import { Face } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'

const signUp = (why: string) => set({ modal: { k: 'account', why }, phone: null })
const goPhone = (phone: 'home' | 'messages' | 'contacts' | 'outfits' | 'pets') => set({ phone })
const ownsPet = (owned: string[], id: PetId) => owned.includes(petKey(id))
const until = (at: number) => {
  const s = Math.max(0, Math.ceil((at - serverNow()) / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`
}
function useTick(ms: number) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), ms); return () => clearInterval(t) }, [ms])
}

/** Every pet, how to get it, and whether it is out with you. Used by the pet shop and the store. */
export function PetList({ buy = true }: { buy?: boolean }) {
  const owned = useStore((s) => s.owned)
  const pets = useStore((s) => s.pets)
  const [sure, setSure] = useState<PetId | null>(null)
  return (
    <ul className="pets">
      {PET_IDS.map((id) => {
        const p = PETS[id] as PetKind
        const mine = ownsPet(owned, id)
        const out = pets.includes(id)
        return (
          <li key={id} className={p.special ? 'special' : undefined}>
            <span className="pet-dot" style={{ background: `linear-gradient(135deg, ${p.c[0]}, ${p.c[1]})` }}><Icon n="paw" size={22} /></span>
            <span><b>{p.name}</b><small>{p.tag}{p.fly ? '. Flies beside you' : ''}</small></span>
            {mine ? <button className={out ? 'btn primary' : 'btn'} onClick={() => togglePet(id)}>{out ? 'With you' : 'Bring along'}</button>
              : p.price && buy ? <button className={sure === id ? 'btn primary' : 'btn'} onClick={() => { if (sure !== id) return setSure(id); setSure(null); unlock(petKey(id)) }}><Icon n="coin" size={16} />{sure === id ? `Buy for ${p.price}?` : p.price}</button>
                : <small className="how">{p.price ? `${p.price} coins at the pet shop` : 'Win it at carnival games'}</small>}
          </li>
        )
      })}
    </ul>
  )
}

export function PetShop() {
  const pets = useStore((s) => s.pets)
  return (
    <>
      <p>Pets follow you around the fest, and everyone can see them. Up to {PET_MAX} can come along at once. You have {pets.length} out.</p>
      <PetList />
      <p className="hint">Kitten, puppy, bunny, chick and duckling can only be won at the carnival games. Bought pets stay yours for good.</p>
    </>
  )
}

/** Matching looks for two, made of free pieces so anyone can wear them right away. */
const PAIRS: { name: string; c: string; a: Partial<AvatarLook>; b: Partial<AvatarLook> }[] = [
  { name: 'Candy cane', c: '#c83313', a: { hair: 'crew', top: 'knit', outer: 'puffer', bottom: 'chinos', shoes: 'snow', hat: 'beanie', neck: 'scarf' }, b: { hair: 'waves', top: 'knit', outer: 'puffer', bottom: 'slim', shoes: 'snow', hat: 'beanie', neck: 'scarf' } },
  { name: 'Midnight', c: '#1d3f8f', a: { hair: 'slick', top: 'henley', outer: 'overshirt', bottom: 'chinos', shoes: 'runner' }, b: { hair: 'bob', top: 'tee', outer: 'cardigan', bottom: 'slim', shoes: 'runner' } },
  { name: 'Pine and snow', c: '#2f6a4a', a: { hair: 'fade', top: 'rugby', outer: 'none', bottom: 'joggers', shoes: 'skate', hat: 'back' }, b: { hair: 'pony', top: 'rugby', outer: 'none', bottom: 'joggers', shoes: 'skate', hat: 'back' } },
]
export function CoupleStore() {
  const me = useStore((s) => s.me)
  const wear = (part: Partial<AvatarLook>, c: string) => {
    if (!me) return
    const colors = { ...me.look.colors }
    for (const k of ['top', 'outer', 'hat', 'neck'] as const) colors[k] = c
    wearOutfit(sanitizeLook({ ...me.look, ...part, colors }))
    toast('Matching look on. Hold hands and ride the coaster together!')
  }
  return (
    <>
      <p>Matching looks for two. Each of you picks one side, in the same color. Then hold hands and ride the coaster side by side.</p>
      <ul className="pairs">{PAIRS.map((p) => (
        <li key={p.name}>
          <span className="pair">{[p.a, p.b].map((part, i) => <Face key={i} name={p.name} look={sanitizeLook({ ...DEFAULT_LOOK, ...(me ? { skin: me.look.skin, head: me.look.head } : {}), ...part, colors: { ...DEFAULT_LOOK.colors, top: p.c, outer: p.c, hat: p.c, neck: p.c } })} size={64} />)}</span>
          <b>{p.name}</b>
          <span className="two"><button className="btn" onClick={() => wear(p.a, p.c)}>Wear left</button><button className="btn" onClick={() => wear(p.b, p.c)}>Wear right</button></span>
        </li>
      ))}</ul>
      <p className="hint">Prizes from the carnival games, like plushies and cotton candy, can be given to each other from the bag.</p>
    </>
  )
}

/** The wheel: a free spin every few hours for signed in players. */
export function Spin() {
  useTick(1000)
  const account = useStore((s) => s.account)
  const spinAt = useStore((s) => s.spinAt)
  const spun = useStore((s) => s.spun)
  const [angle, setAngle] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [shown, setShown] = useState<number | null>(null)
  const ready = serverNow() >= spinAt
  const n = SPIN_PRIZES.length
  useEffect(() => {
    if (!spun || spun.key === shown || !spinning) return
    // Lands with the prize under the pointer at the top, after a few turns
    const slice = 360 / n
    const target = 360 * 6 - (spun.prize * slice + slice / 2)
    setAngle((a) => a - (a % 360) + target)
    const t = setTimeout(() => { setSpinning(false); setShown(spun.key); blip('good') }, 4200)
    return () => clearTimeout(t)
  }, [spun, shown, spinning, n])
  const go = () => {
    if (!account) return signUp('Create an ID to spin the wheel. It comes with free coins too.')
    setSpinning(true)
    setShown(null)
    set({ spun: null })
    send({ t: 'spin' })
    blip('tap')
  }
  return (
    <div className="spin">
      <div className="wheel-wrap">
        <svg viewBox="-110 -110 220 220" className="wheel" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4s cubic-bezier(.12,.6,.1,1)' : 'none' }} aria-hidden="true">
          {SPIN_PRIZES.map((p, i) => {
            const a0 = ((i / n) * 360 - 90) * (Math.PI / 180)
            const a1 = (((i + 1) / n) * 360 - 90) * (Math.PI / 180)
            const mid = (a0 + a1) / 2
            return (
              <g key={i}>
                <path d={`M0 0L${Math.cos(a0) * 100} ${Math.sin(a0) * 100}A100 100 0 0 1 ${Math.cos(a1) * 100} ${Math.sin(a1) * 100}Z`} fill={p.color} stroke="#fff" strokeWidth="1.5" />
                <text x={Math.cos(mid) * 62} y={Math.sin(mid) * 62} transform={`rotate(${(mid * 180) / Math.PI + 90} ${Math.cos(mid) * 62} ${Math.sin(mid) * 62})`} textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="700" fill="#1b1c20">{p.label}</text>
              </g>
            )
          })}
          <circle r="14" fill="#f2bf2f" stroke="#fff" strokeWidth="3" />
        </svg>
        <i className="pointer" />
      </div>
      {shown !== null && spun ? <p className="note won" role="status">{spinText(spun)}!</p> : null}
      {!account ? <button className="btn primary" onClick={go}>Create ID to spin</button>
        : <button className="btn primary" disabled={!ready || spinning} onClick={go}><Icon n="wheel" size={18} />{spinning ? 'Spinning…' : ready ? 'Spin' : `Next spin in ${until(spinAt)}`}</button>}
      <p className="hint">One free spin every {SPIN_MS / 3_600_000} hours. Prizes are coins, carnival prizes or a pet. Nothing to pay, nothing to lose.</p>
    </div>
  )
}

/** Saved people. Online ones can be messaged. */
export function ContactsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const contacts = useStore((s) => s.contacts)
  const players = useStore((s) => s.players)
  const colorContacts = useStore((s) => s.colorContacts)
  const here = useMemo(() => new Map(Object.values(players).filter((p) => p.tag).map((p) => [p.tag, p])), [players])
  const list = [...contacts].sort((a, b) => Number(here.has(b.tag)) - Number(here.has(a.tag)) || a.name.localeCompare(b.name))
  return (
    <>
      <Bar title="Contacts" />
      <ul className="rows contacts">
        {!list.length && <li className="empty">Nobody saved yet. Walk up to someone, interact, and pick Save to contacts.</li>}
        {list.map((c) => {
          const p = here.get(c.tag)
          return (
            <li key={c.tag}>
              <div className="row">
                <Face name={p?.name ?? c.name} look={p?.look} size={44} />
                <span><b style={colorContacts ? { color: hueOf(c.tag) } : undefined}>{p?.name ?? c.name}</b><small>{p ? 'At the fest now' : 'Not here right now'}</small></span>
                {p && <button className="icon-btn" aria-label={`Message ${p.name}`} onClick={() => set({ dmWith: p.id, phone: 'messages' })}><Icon n="chat" size={20} /></button>}
                <button className="icon-btn" aria-label={`Remove ${c.name}`} onClick={() => toggleContact(c.tag, false, c.name)}><Icon n="close" size={18} /></button>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="hint">Contacts are kept with your ID, so they are still here next time.{colorContacts ? ' Their names show in color over their heads.' : ''}</p>
    </>
  )
}

/** Looks saved with the account, up to OUTFIT_SLOTS. */
export function OutfitsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const account = useStore((s) => s.account)
  const outfits = useStore((s) => s.outfits)
  const me = useStore((s) => s.me)
  const [name, setName] = useState('')
  if (!account) return <><Bar title="Outfits" /><div className="work"><p>Save your favourite looks and switch between them in one tap.</p><button className="btn primary" onClick={() => signUp('Create an ID to save outfits.')}>Create ID or sign in</button></div></>
  const free = Array.from({ length: OUTFIT_SLOTS }, (_, i) => i).find((i) => !outfits.some((o) => o.slot === i))
  const save = (slot: number, label: string) => {
    if (!me) return
    saveOutfit(slot, label.trim() || `Outfit ${slot + 1}`, me.look)
    setName('')
    toast('Outfit saved')
  }
  return (
    <>
      <Bar title="Outfits" />
      <div className="work outfits">
        {free !== undefined ? (
          <form className="save-row" onSubmit={(e) => { e.preventDefault(); save(free, name) }}>
            <input value={name} maxLength={24} placeholder="Name this look" onChange={(e) => setName(e.target.value)} aria-label="Outfit name" />
            <button className="btn primary" type="submit">Save current look</button>
          </form>
        ) : <p className="hint">All {OUTFIT_SLOTS} slots are used. Replace one below.</p>}
        <ul className="outfit-grid">
          {[...outfits].sort((a, b) => a.slot - b.slot).map((o) => (
            <li key={o.slot}>
              <button className="show" onClick={() => { wearOutfit(o.look); toast(`Wearing ${o.name}`) }} aria-label={`Wear ${o.name}`}><Face name={o.name} look={o.look} size={72} /></button>
              <b>{o.name}</b>
              <span className="two">
                <button className="btn" onClick={() => save(o.slot, o.name)}>Replace</button>
                <button className="icon-btn" aria-label={`Delete ${o.name}`} onClick={() => send({ t: 'unoutfit', slot: o.slot })}><Icon n="close" size={16} /></button>
              </span>
            </li>
          ))}
        </ul>
        <p className="hint">Tap a look to wear it. Pieces you have not bought are left out.</p>
      </div>
    </>
  )
}

export function PetsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  return (
    <>
      <Bar title="Pets" />
      <div className="work"><p>Tap Bring along and they follow you. Up to {PET_MAX} at a time.</p><PetList buy={false} /><button className="btn" onClick={() => set({ phone: null, modal: { k: 'counter', shop: 'pets' } })}>Open the pet shop</button></div>
    </>
  )
}

/** The carnival games: short, simple, and a prize when you win. */
export function CarnivalPlay({ game }: { game: CarnivalGame }) {
  const info = CARNIVAL_GAMES.find((g) => g.id === game)!
  const [round, setRound] = useState(0)
  const [state, setState] = useState<'ready' | 'play' | 'won' | 'lost'>('ready')
  const won = useStore((s) => s.won)
  const [seen, setSeen] = useState(-1)
  const ref = useRef<HTMLCanvasElement>(null)
  const tapped = useRef<{ x: number; y: number } | null>(null)
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (state !== 'play') return
    const c = ref.current!
    const g = c.getContext('2d')!
    const W = (c.width = 480)
    const H = (c.height = 320)
    let raf = 0
    const t0 = performance.now()
    const rnd = (a: number, b: number) => a + Math.random() * (b - a)
    // Each game keeps its own little state
    let shots = 0
    let hits = 0
    let end = ''
    const ducks = Array.from({ length: 5 }, (_, i) => ({ x: -i * 110, y: 120 + (i % 2) * 70, v: rnd(90, 150), hit: 0 }))
    const balloons = Array.from({ length: 12 }, (_, i) => ({ x: 70 + (i % 6) * 68, y: 80 + Math.floor(i / 6) * 90, c: ['#ff5d8f', '#ffd166', '#5fd3ff', '#5ff0b0', '#ff8f3d', '#b06bff'][i % 6], pop: 0 }))
    let meter = 0
    const frame = (now: number) => {
      const t = (now - t0) / 1000
      g.fillStyle = '#16302a'
      g.fillRect(0, 0, W, H)
      const tap = tapped.current
      tapped.current = null
      if (game === 'rings') {
        // A ring slides along; drop it when it is over the lit bottle
        const target = 1 + (shots % 3)
        const x = W / 2 + Math.sin(t * (2 + shots * 0.35)) * 190
        for (let i = 0; i < 5; i++) {
          const bx = 80 + i * 80
          g.fillStyle = i === target ? '#5ff0b0' : '#2f8f5f'
          g.fillRect(bx - 12, 200, 24, 70)
          g.fillRect(bx - 6, 180, 12, 22)
        }
        g.strokeStyle = '#ffd166'
        g.lineWidth = 7
        g.beginPath()
        g.ellipse(x, 120, 30, 10, 0, 0, 7)
        g.stroke()
        if (tap) {
          shots++
          if (Math.abs(x - (80 + target * 80)) < 22) { hits++; blip('good') } else blip('tap')
        }
        setStatus(`Rings on: ${hits} of 3. Rings left: ${5 - shots}`)
        if (hits >= 3) end = 'won'
        else if (shots >= 5) end = 'lost'
      } else if (game === 'ducks') {
        const left = Math.max(0, 15 - t)
        for (const d of ducks) {
          d.x += d.v / 60
          if (d.x > W + 40) { d.x = -40; d.hit = 0; d.v = rnd(100, 170) }
          if (d.hit) continue
          g.fillStyle = '#ffd166'
          g.beginPath(); g.ellipse(d.x, d.y, 26, 18, 0, 0, 7); g.fill()
          g.beginPath(); g.arc(d.x + 18, d.y - 18, 12, 0, 7); g.fill()
          g.fillStyle = '#ff8f3d'; g.fillRect(d.x + 28, d.y - 20, 12, 6)
          if (tap && Math.hypot(tap.x - d.x, tap.y - d.y) < 30) { d.hit = 1; hits++; blip('good') }
        }
        g.fillStyle = '#2c6fa8'
        g.fillRect(0, 250, W, 70)
        setStatus(`Splats: ${hits} of 6. ${Math.ceil(left)}s left`)
        if (hits >= 6) end = 'won'
        else if (left <= 0) end = 'lost'
      } else if (game === 'darts') {
        // The aim drifts; a dart pops what it lands on
        const ax = W / 2 + Math.sin(t * 1.7) * 190 + Math.sin(t * 4.1) * 30
        const ay = 125 + Math.cos(t * 2.3) * 70
        for (const b of balloons) {
          if (b.pop) continue
          g.fillStyle = b.c
          g.beginPath(); g.ellipse(b.x, b.y, 24, 30, 0, 0, 7); g.fill()
        }
        g.strokeStyle = '#ffffff'
        g.lineWidth = 3
        g.beginPath(); g.arc(ax, ay, 14, 0, 7); g.moveTo(ax - 22, ay); g.lineTo(ax + 22, ay); g.moveTo(ax, ay - 22); g.lineTo(ax, ay + 22); g.stroke()
        if (tap) {
          shots++
          const b = balloons.find((x) => !x.pop && Math.hypot(x.x - ax, x.y - ay) < 30)
          if (b) { b.pop = 1; hits++; blip('good') } else blip('tap')
        }
        setStatus(`Popped: ${hits} of 8. Darts left: ${10 - shots}`)
        if (hits >= 8) end = 'won'
        else if (shots >= 10) end = 'lost'
      } else {
        // The meter runs up and down; hit when it is in the gold
        meter = (Math.sin(t * (3.2 + shots * 0.6)) + 1) / 2
        g.fillStyle = '#2b2f36'
        g.fillRect(W / 2 - 30, 30, 60, 260)
        g.fillStyle = '#f2bf2f'
        g.fillRect(W / 2 - 30, 30, 60, 26)
        g.fillStyle = '#c83313'
        g.fillRect(W / 2 - 26, 290 - meter * 260, 52, 10)
        g.fillStyle = '#ffd166'
        g.beginPath(); g.arc(W / 2, 22, 16, 0, 7); g.fill()
        if (tap) {
          shots++
          if (meter > 0.9) { hits++; blip('good') } else blip('tap')
        }
        setStatus(`Swings left: ${3 - shots}`)
        if (hits >= 1) end = 'won'
        else if (shots >= 3) end = 'lost'
      }
      if (end) {
        setState(end as 'won' | 'lost')
        if (end === 'won') winCarnival(game)
        return
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [state, game, round])
  const start = () => {
    startCarnival(game)
    setSeen(get().won?.key ?? -1)
    setState('play')
    setRound((r) => r + 1)
  }
  const prize = won && won.key !== seen ? won : null
  return (
    <div className="carnival">
      <p>{info.blurb} Win and a prize goes in your bag. Sometimes it is a pet.</p>
      <div className="game-box">
        <canvas ref={ref} className="cg" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); tapped.current = { x: ((e.clientX - r.left) / r.width) * 480, y: ((e.clientY - r.top) / r.height) * 320 } }} />
        {state !== 'play' && (
          <div className="cg-over">
            {state === 'won' && <p className="won">{prize ? (prize.pet ? `You won a pet: ${PETS[prize.pet].name}!` : prize.item ? <><ItemIcon item={prize.item} size={40} /> You won a {ITEMS[prize.item].name.toLowerCase()}!</> : 'You won!') : 'You won!'}</p>}
            {state === 'lost' && <p>So close. Try again?</p>}
            <button className="btn primary" onClick={start}>{state === 'ready' ? 'Play' : 'Play again'}</button>
          </div>
        )}
      </div>
      {state === 'play' && <p className="note" role="status">{status}</p>}
      {prize?.pet && state === 'won' && <button className="btn" onClick={() => togglePet(prize.pet!)}>Bring {PETS[prize.pet].name} along</button>}
      <p className="hint">Free to play, as often as you like.</p>
    </div>
  )
}

export { goPhone }
