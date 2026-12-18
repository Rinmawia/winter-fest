import {
  type AvatarLook, CARNIVAL_GAMES, type CarnivalGame, DEFAULT_LOOK, ITEMS, PETS, PET_IDS, PET_MAX, type PetId, type PetKind, SPIN_MS, SPIN_PRIZES, petKey, sanitizeLook,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { spinText, startCarnival, toggleContact, togglePet, wearOutfit, winCarnival } from '../lib/fun.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { unlock } from '../lib/shop.ts'
import { get, hueOf, set, toast, useStore } from '../lib/store.ts'
import { BOOTHS, BOOTH_HOW, CH, CW, type Touch } from './carnival.ts'
import { Face } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'

const signUp = (why: string) => set({ modal: { k: 'account', why }, phone: null })
const goPhone = (phone: 'home' | 'messages' | 'contacts' | 'pets') => set({ phone })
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
        <svg viewBox="-112 -112 224 224" className="wheel" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4s cubic-bezier(.12,.6,.1,1)' : 'none' }} aria-hidden="true">
          {SPIN_PRIZES.map((p, i) => {
            const a0 = ((i / n) * 360 - 90) * (Math.PI / 180)
            const a1 = (((i + 1) / n) * 360 - 90) * (Math.PI / 180)
            const mid = (a0 + a1) / 2
            return (
              <g key={i}>
                <path d={`M0 0L${Math.cos(a0) * 100} ${Math.sin(a0) * 100}A100 100 0 0 1 ${Math.cos(a1) * 100} ${Math.sin(a1) * 100}Z`} fill={p.color} stroke={'rare' in p ? '#fff3c4' : '#fff'} strokeWidth={'rare' in p ? 2.5 : 1.5} />
                {'rare' in p && <text x={Math.cos(mid) * 86} y={Math.sin(mid) * 86} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill="#fff">★</text>}
                <text x={Math.cos(mid) * 58} y={Math.sin(mid) * 58} transform={`rotate(${(mid * 180) / Math.PI + 90} ${Math.cos(mid) * 58} ${Math.sin(mid) * 58})`} textAnchor="middle" dominantBaseline="middle" fontSize={p.label.length > 9 ? 8 : 10} fontWeight="800" fill="#1b1c20">{p.label}</text>
              </g>
            )
          })}
          <circle r="104" fill="none" stroke="#f2bf2f" strokeWidth="6" />
          {Array.from({ length: 22 }, (_, i) => <circle key={i} cx={Math.cos((i / 22) * Math.PI * 2) * 104} cy={Math.sin((i / 22) * Math.PI * 2) * 104} r="2.4" fill={i % 2 ? '#fff6d8' : '#ff8fb8'} />)}
          <circle r="14" fill="#f2bf2f" stroke="#fff" strokeWidth="3" />
        </svg>
        <i className="pointer" />
      </div>
      {shown !== null && spun ? <p className="note won" role="status">{spinText(spun)}!</p> : null}
      {!account ? <button className="btn primary" onClick={go}>Create ID to spin</button>
        : <button className="btn primary" disabled={!ready || spinning} onClick={go}><Icon n="wheel" size={18} />{spinning ? 'Spinning…' : ready ? 'Spin' : `Next spin in ${until(spinAt)}`}</button>}
      <p className="hint">One free spin every {SPIN_MS / 3_600_000} hours. Coins, carnival prizes, outfit pieces and pets. Starred prizes are rare: a rare pet about 1 spin in 80, the 1000 coin jackpot about 1 in 300. Nothing to pay, nothing to lose.</p>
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

/** Slots first: who is out with you, then the pets you own, then the rest of the list. */
export function PetsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const owned = useStore((s) => s.owned)
  const pets = useStore((s) => s.pets)
  const [pick, setPick] = useState<number | null>(null)
  const [more, setMore] = useState(false)
  const mine = PET_IDS.filter((id) => ownsPet(owned, id))
  const home = mine.filter((id) => !pets.includes(id))
  const dot = (id: PetId, size = 22) => {
    const p = PETS[id] as PetKind
    return <span className="pet-dot" style={{ background: `linear-gradient(135deg, ${p.c[0]}, ${p.c[1]})` }}><Icon n="paw" size={size} /></span>
  }
  const swap = (slot: number, id: PetId) => {
    const next = [...pets]
    if (slot < next.length) next[slot] = id
    else next.push(id)
    set({ pets: next })
    send({ t: 'pets', pets: next })
    blip('tap')
    setPick(null)
  }
  return (
    <>
      <Bar title="Pets" />
      <div className="work pets-app">
        <section>
          <h3>With you <small>{pets.length} of {PET_MAX}</small></h3>
          <ul className="pet-slots">
            {Array.from({ length: PET_MAX }, (_, i) => {
              const id = pets[i]
              return (
                <li key={i} className={pick === i ? 'on' : undefined}>
                  {id ? (
                    <>
                      <button className="slot" onClick={() => setPick(pick === i ? null : i)} aria-label={`Swap ${PETS[id].name}`}>{dot(id, 28)}<b>{PETS[id].name}</b></button>
                      <button className="btn" onClick={() => togglePet(id)}>Send home</button>
                    </>
                  ) : (
                    <button className="slot empty" onClick={() => (home.length ? setPick(pick === i ? null : i) : setMore(true))}>
                      <span className="pet-dot"><Icon n="plus" size={24} /></span><b>Empty slot</b><small>{home.length ? 'Tap to bring a pet' : 'Get a pet below'}</small>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          {pick !== null && (
            <div className="pet-pick">
              <p>{pets[pick] ? `Swap ${PETS[pets[pick]].name} for` : 'Bring along'}</p>
              {home.length ? <div className="chips">{home.map((id) => <button key={id} className="chip" onClick={() => swap(pick, id)}>{dot(id, 16)}{PETS[id].name}</button>)}</div> : <small>All your pets are already out.</small>}
            </div>
          )}
        </section>
        <section>
          <h3>Your pets <small>{mine.length}</small></h3>
          {mine.length ? (
            <ul className="pet-own">
              {mine.map((id) => {
                const out = pets.includes(id)
                return (
                  <li key={id}>
                    <button onClick={() => togglePet(id)} aria-pressed={out}>{dot(id, 24)}<b>{PETS[id].name}</b><small>{out ? 'With you' : 'At home'}</small></button>
                  </li>
                )
              })}
            </ul>
          ) : <p className="hint">No pets yet. Win one at the carnival games or adopt one at the pet shop.</p>}
        </section>
        <section>
          <button className="more-h" onClick={() => setMore(!more)} aria-expanded={more}><h3>All pets</h3><Icon n={more ? 'minus' : 'plus'} size={16} /></button>
          {more && <PetList buy={false} />}
          <button className="btn" onClick={() => set({ phone: null, modal: { k: 'counter', shop: 'pets' } })}>Open the pet shop</button>
        </section>
      </div>
    </>
  )
}

/** The carnival games. Each booth runs on its own board; a win asks the server for a prize. */
export function CarnivalPlay({ game }: { game: CarnivalGame }) {
  const info = CARNIVAL_GAMES.find((g) => g.id === game)!
  const [round, setRound] = useState(0)
  const [state, setState] = useState<'ready' | 'play' | 'won' | 'lost'>('ready')
  const won = useStore((s) => s.won)
  const [seen, setSeen] = useState(-1)
  const ref = useRef<HTMLCanvasElement>(null)
  const touch = useRef<Touch>({ x: CW / 2, y: CH / 2, down: false, pressed: false, released: false })
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (state !== 'play') return
    const c = ref.current!
    const g = c.getContext('2d')!
    c.width = CW * 2
    c.height = CH * 2
    g.scale(2, 2)
    const booth = BOOTHS[game]()
    let raf = 0
    let last = performance.now()
    let said = ''
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      booth.step(dt, touch.current)
      touch.current.pressed = false
      touch.current.released = false
      booth.draw(g)
      if (booth.sound) { blip(booth.sound === 'big' ? 'good' : booth.sound); booth.sound = null }
      if (booth.status !== said) { said = booth.status; setStatus(said) }
      if (booth.end) {
        setState(booth.end)
        if (booth.end === 'won') winCarnival(game)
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
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    touch.current.x = ((e.clientX - r.left) / r.width) * CW
    touch.current.y = ((e.clientY - r.top) / r.height) * CH
  }
  const prize = won && won.key !== seen ? won : null
  return (
    <div className="carnival">
      <p>{BOOTH_HOW[game]}</p>
      <div className="game-box">
        <canvas
          ref={ref}
          className="cg"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); touch.current.down = true; touch.current.pressed = true }}
          onPointerMove={at}
          onPointerUp={(e) => { at(e); touch.current.down = false; touch.current.released = true }}
          onPointerCancel={() => { touch.current.down = false; touch.current.released = true }}
        />
        {state !== 'play' && (
          <div className="cg-over">
            {state === 'ready' && <p><b>{info.name}</b></p>}
            {state === 'won' && <p className="won">{prize ? (prize.pet ? `You won a pet: ${PETS[prize.pet].name}!` : prize.item ? <><ItemIcon item={prize.item} size={40} /> You won a {ITEMS[prize.item].name.toLowerCase()}!</> : 'You won!') : 'You won!'}</p>}
            {state === 'lost' && <p>So close. Try again?</p>}
            <button className="btn primary" onClick={start}>{state === 'ready' ? 'Play' : 'Play again'}</button>
          </div>
        )}
      </div>
      {state === 'play' && <p className="note" role="status">{status}</p>}
      {prize?.pet && state === 'won' && <button className="btn" onClick={() => togglePet(prize.pet!)}>Bring {PETS[prize.pet].name} along</button>}
      <p className="hint">Free to play, as often as you like. Win and a prize goes in your bag. Sometimes it is a pet.</p>
    </div>
  )
}

export { goPhone }
