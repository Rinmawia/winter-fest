import {
  type AvatarLook, CARNIVAL_GAMES, type CarnivalGame, DEFAULT_LOOK, ITEMS, PETS, PET_IDS, PET_MAX, type PetId, type PetKind, SPIN_MS, SPIN_PRIZES, petKey, sanitizeLook,
} from '@winter-fest/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { revealSpin, spinText, startCarnival, toggleContact, togglePet, wearOutfit, winCarnival } from '../lib/fun.ts'
import { send } from '../lib/net.ts'
import { openDm } from '../lib/dm.ts'
import { ents, me, serverNow } from '../lib/runtime.ts'
import { teleportToPlayer } from '../lib/actions.ts'
import { unlock } from '../lib/shop.ts'
import { get, hueOf, set, toast, useStore } from '../lib/store.ts'
import { rectOf } from '../lib/rect.ts'
import { SponsorLine } from './Sponsor.tsx'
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
/** A big word and a small one for each slice, short enough to read across it. */
function wheelLabel(p: (typeof SPIN_PRIZES)[number]): [string, string] {
  switch (p.kind) {
    case 'coins': return [String(p.coins), p.coins >= 1000 ? 'jackpot' : 'coins']
    case 'item': return ['Prize', 'carnival']
    case 'piece': return ['Outfit', 'piece']
    case 'pet': return ['Pet', 'friend']
    case 'rarePet': return ['Rare', 'pet']
  }
}

export function Spin() {
  useTick(1000)
  const account = useStore((s) => s.account)
  const spinAt = useStore((s) => s.spinAt)
  const spun = useStore((s) => s.spun)
  const wheel = useRef<SVGSVGElement>(null)
  const pointer = useRef<SVGSVGElement>(null)
  const angle = useRef(0)
  const [spinning, setSpinning] = useState(false)
  const [shown, setShown] = useState<number | null>(null)
  const ready = serverNow() >= spinAt
  const n = SPIN_PRIZES.length
  useEffect(() => {
    if (!spun || spun.key === shown || !spinning) return
    // Lands with the prize under the pointer at the top, after a few turns, ticking past every peg
    const slice = 360 / n
    const from = angle.current
    const to = from - (from % 360) + 360 * 7 - (spun.prize * slice + slice / 2)
    const t0 = performance.now()
    const len = 5200
    let peg = Math.floor(from / slice)
    let raf = 0
    const frame = (t: number) => {
      const k = Math.min(1, (t - t0) / len)
      // Quick start, long tense crawl at the end
      const a = from + (to - from) * (1 - (1 - k) ** 4)
      angle.current = a
      if (wheel.current) wheel.current.style.transform = `rotate(${a}deg)`
      const p = Math.floor(a / slice)
      if (p !== peg) {
        peg = p
        blip('tick')
        pointer.current?.animate([{ rotate: '-22deg' }, { rotate: '0deg' }], { duration: 140, easing: 'ease-out' })
      }
      if (k < 1) { raf = requestAnimationFrame(frame); return }
      setSpinning(false)
      setShown(spun.key)
      revealSpin(spun)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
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
      <div className={`wheel-wrap${spinning ? ' spinning' : ''}${shown !== null && spun ? ' landed' : ''}`}>
        <svg ref={wheel} viewBox="-118 -118 236 236" className="wheel" style={{ transform: `rotate(${angle.current}deg)` }} aria-hidden="true">
          <defs>
            <radialGradient id="wheel-shade" r="1">
              <stop offset="0.35" stopColor="#fff" stopOpacity="0.28" />
              <stop offset="0.8" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.18" />
            </radialGradient>
            <linearGradient id="wheel-rim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffe39a" /><stop offset="0.5" stopColor="#e0a21c" /><stop offset="1" stopColor="#a8700c" />
            </linearGradient>
          </defs>
          <circle r="114" fill="url(#wheel-rim)" />
          <circle r="104" fill="#3b1f0c" />
          {SPIN_PRIZES.map((p, i) => {
            const half = 180 / n
            const a = (half * Math.PI) / 180
            const rare = 'rare' in p
            const [big, small] = wheelLabel(p)
            return (
              <g key={i} transform={`rotate(${(i + 0.5) * (360 / n)})`}>
                <path d={`M0 0L${-Math.sin(a) * 100} ${-Math.cos(a) * 100}A100 100 0 0 1 ${Math.sin(a) * 100} ${-Math.cos(a) * 100}Z`} fill={p.color} stroke="#fff8e6" strokeWidth="1.4" />
                {rare && <path d="M0 -95l2.4 4.9 5.4.8-3.9 3.8.9 5.4L0 -82.6l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" fill="#fff" stroke="#b97a12" strokeWidth="0.8" />}
                <text y={rare ? -66 : -72} textAnchor="middle" dominantBaseline="middle" fontSize={big.length > 4 ? 11 : big.length > 3 ? 13 : 15} fontWeight="850" fill="#1b1c20">{big}</text>
                <text y={rare ? -54 : -59} textAnchor="middle" dominantBaseline="middle" fontSize="7.5" fontWeight="700" fill="#1b1c20" opacity="0.75" letterSpacing="0.3">{small}</text>
              </g>
            )
          })}
          <circle r="100" fill="url(#wheel-shade)" />
          {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={Math.cos((i / 24) * Math.PI * 2) * 109} cy={Math.sin((i / 24) * Math.PI * 2) * 109} r="3" className={i % 2 ? 'bulb b1' : 'bulb b0'} fill={i % 2 ? '#fff6d8' : '#ff8fb8'} stroke="#7a4a08" strokeWidth="0.6" />)}
          <circle r="22" fill="url(#wheel-rim)" stroke="#fff8e6" strokeWidth="2.5" />
          <path d="M0 -11l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L0 5.5l-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z" fill="#fff8e6" />
        </svg>
        <svg ref={pointer} className="pointer" viewBox="0 0 40 52" aria-hidden="true"><path d="M20 50L4 14a16 16 0 1 1 32 0z" fill="#c8312a" stroke="#fff8e6" strokeWidth="3" strokeLinejoin="round" /><circle cx="20" cy="16" r="6" fill="#fff8e6" /></svg>
      </div>
      {shown !== null && spun ? <p className="note won" role="status">{spinText(spun)}!</p> : null}
      {!account ? <button className="btn primary" onClick={go}>Create ID to spin</button>
        : <button className="btn primary" disabled={!ready || spinning} onClick={go}><Icon n="wheel" size={18} />{spinning ? 'Spinning…' : ready ? 'Spin' : `Next spin in ${until(spinAt)}`}</button>}
      <p className="hint">One free spin every {SPIN_MS / 3_600_000} hours. Coins, carnival prizes, outfit pieces and pets. Starred prizes are rare: a rare pet about 1 spin in 80, the 1000 coin jackpot about 1 in 300. Nothing to pay, nothing to lose.</p>
    </div>
  )
}

/** Saved people as cards. People at the fest can be messaged or visited. */
export function ContactsApp({ Bar }: { Bar: (p: { title: string }) => React.ReactNode }) {
  const contacts = useStore((s) => s.contacts)
  const players = useStore((s) => s.players)
  const colorContacts = useStore((s) => s.colorContacts)
  const [ask, setAsk] = useState<string | null>(null)
  const here = useMemo(() => new Map(Object.values(players).filter((p) => p.tag).map((p) => [p.tag, p])), [players])
  const list = [...contacts].sort((a, b) => Number(here.has(b.tag)) - Number(here.has(a.tag)) || a.name.localeCompare(b.name))
  const away = (id: string) => {
    const e = ents.get(id)
    if (!e) return ''
    const d = Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z)
    return d < 3 ? ' · right next to you' : ` · ${Math.round(d)} m away`
  }
  return (
    <>
      <Bar title="Contacts" />
      <div className="contact-cards">
        {!list.length && <p className="empty">Nobody saved yet. Walk up to someone, interact, and pick Save to contacts.</p>}
        {list.map((c) => {
          const p = here.get(c.tag)
          const name = p?.name ?? c.name
          return (
            <article key={c.tag} className={`contact-card${p ? ' on' : ''}`}>
              <div className="who">
                <span className="face-wrap"><Face name={name} look={p?.look} size={52} />{p && <i className="dot" aria-hidden />}</span>
                <span className="txt"><b style={colorContacts ? { color: hueOf(c.tag) } : undefined}>{name}</b><small>{p ? `At the fest now${away(p.id)}` : 'Not here right now'}</small></span>
              </div>
              {ask === c.tag ? (
                <div className="acts confirm">
                  <span>Remove {name}?</span>
                  <button className="btn" onClick={() => setAsk(null)}>Keep</button>
                  <button className="btn danger" onClick={() => { setAsk(null); toggleContact(c.tag, false, c.name) }}>Remove</button>
                </div>
              ) : (
                <div className="acts">
                  <button className="act" onClick={() => openDm(c.tag)}><Icon n="chat" size={20} /><span>Message</span></button>
                  <button className="act" disabled={!p} onClick={() => p && teleportToPlayer(p.id)}><Icon n="map" size={20} /><span>Teleport</span></button>
                  <button className="act del" onClick={() => setAsk(c.tag)}><Icon n="trash" size={20} /><span>Delete</span></button>
                </div>
              )}
            </article>
          )
        })}
        <p className="hint">Contacts are kept with your ID, so they are still here next time.{colorContacts ? ' Their names show in color over their heads.' : ''}</p>
      </div>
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
    const r = rectOf(e.currentTarget)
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
      <SponsorLine />
      {state === 'play' && <p className="note" role="status">{status}</p>}
      {prize?.pet && state === 'won' && <button className="btn" onClick={() => togglePet(prize.pet!)}>Bring {PETS[prize.pet].name} along</button>}
      <p className="hint">Free to play, as often as you like. Win and a prize goes in your bag. Sometimes it is a pet.</p>
    </div>
  )
}

export { goPhone }
