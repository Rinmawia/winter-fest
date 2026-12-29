import { BLAST, LEGENDS, LEGENDS_BY_PRICE, stallFee, isStore, plotFull, slotText, CARNIVAL_GAMES, AD_HEADLINE, CLOTH_COLORS, GAMES, type GameId, ITEMS, RUAI_PLATE, ITEM_PRICE, type ItemId, type LinkKind, SUPER_MAX, SUPER_TIERS, type TierId, WISH_MAX, keepsCopy, paiseFor, rupees, ctaHref } from '@winter-fest/shared'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { follow, give } from '../lib/actions.ts'
import { GiftTo } from './Inventory.tsx'
import { GiftSkinButton } from './Skins.tsx'
import { LEGEND_LOOKS } from './Editor.tsx'
import { WarInvite } from './WarLobby.tsx'
import { InvadersGame } from './InvadersGame.tsx'
import { blip } from '../lib/audio.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { block, openDmWith, tagOf } from '../lib/dm.ts'
import { ents, input, me, serverNow } from '../lib/runtime.ts'
import { NO_SCORES, set, toast, useStore } from '../lib/store.ts'
import { Coins } from './Coins.tsx'
import { Daily, Store, WarDesk } from './Shops.tsx'
import { CarnivalPlay, CoupleStore, PetShop, Spin } from './Fun.tsx'
import { openProfile } from '../lib/feed.ts'
import { toggleContact } from '../lib/fun.ts'
import { CATS } from '../lib/cats.ts'
import { catNow, feedCat, holdCat, patCat } from '../scene/Cats.tsx'
import { CLOVER_CARD, clover, feedClover, holdClover, isBusy, patClover, startFetch, thrower } from '../lib/clover.ts'
import { GH, GW, HOWTO, MAKE, type Game, type Pad } from './games.ts'
import { Face, Figure } from './Face.tsx'
import { Icon, ItemIcon } from './Icon.tsx'
import { Donate, Social, Stats, SuperPicture } from './Biz.tsx'
import { OutfitView } from './Outfit.tsx'
import { ApiStand } from './Api.tsx'
import { RuaiCounter } from './Ruai.tsx'
import { ThlengTable } from './Thleng.tsx'
import { Hnaruak } from './Jobs.tsx'
import { PotMenu, BonfireMenu, TentMenu } from './Camp.tsx'
import { isMine } from '../lib/camp.ts'
import { CoffeeMenu } from './Coffee.tsx'
import { ShelterPlan } from './Shelter.tsx'
import { Bucket, FishBuyer } from './River.tsx'
import { OnBoard } from './Floaty.tsx'
import { CafeMenu } from './Cafe.tsx'
import { PileGame } from './Pile.tsx'
import { FloorGiftFor, FloorGifts } from './Floor.tsx'
import { Pic } from './Pic.tsx'
import { sendBiz, useBiz } from '../lib/biz.ts'
import { rectOf } from '../lib/rect.ts'

const close = () => set({ modal: null })
const Account = lazy(() => import('../portal/Account.tsx'))
const Shop = lazy(() => import('../portal/Shop.tsx'))
const Admin = lazy(() => import('../portal/Admin.tsx'))

export function Modals() {
  const modal = useStore((s) => s.modal)
  useEffect(() => { if (modal) input.keys.clear() }, [modal])
  if (!modal) return null
  switch (modal.k) {
    case 'player': return <PlayerMenu id={modal.id} />
    case 'give': return <Give to={modal.to} item={modal.item} />
    case 'stall': return <Stall n={modal.n} />
    case 'wish': return <Wish />
    case 'super': return <Super />
    case 'coins': return <Sheet title="Top up coins"><Coins /></Sheet>
    case 'account': return <Sheet title="Your ID"><Suspense fallback={<p>Loading…</p>}><Account why={modal.why} /></Suspense></Sheet>
    case 'daily': return <Sheet title="Daily coins"><Daily /></Sheet>
    case 'gift': return <Sheet title={modal.buy ? 'Gift a skin' : 'Gift to someone'}><GiftTo key={modal.key} k={modal.key} buy={modal.buy} to={modal.to} done={close} /></Sheet>
    case 'skinFor': return <SkinFor id={modal.id} />
    case 'warInvite': return <Sheet title="Invite to your match"><WarInvite /></Sheet>
    case 'store': return <Sheet title="Store" wide><Store key={modal.tab} first={modal.tab} /></Sheet>
    case 'spin': return <Sheet title="Spin the wheel"><Spin /></Sheet>
    case 'keys': return <Sheet title="Keyboard shortcuts"><Keys /></Sheet>
    case 'carnival': return <Sheet title={CARNIVAL_GAMES.find((g) => g.id === modal.game)!.name}><CarnivalPlay key={modal.game} game={modal.game} /></Sheet>
    case 'counter': return <Sheet title={modal.shop === 'pets' ? 'Pet shop' : 'Couple store'} wide>{modal.shop === 'pets' ? <PetShop /> : <CoupleStore />}</Sheet>
    case 'war': return <Sheet title="Gel Blaster War"><WarDesk /></Sheet>
    case 'arcade': return modal.game === 'invaders' ? <Sheet title="Frost Invaders" wide><InvadersGame /></Sheet> : <Arcade key={modal.game} id={modal.game} />
    case 'biz': return <Sheet title="My stall" huge><div className="work"><Suspense fallback={<p>Loading…</p>}><Shop slot={modal.slot} /></Suspense></div></Sheet>
    case 'admin': return <Sheet title="Admin" huge><div className="work"><Suspense fallback={<p>Loading…</p>}><Admin /></Suspense></div></Sheet>
    case 'social': return <Sheet title={modal.kind === 'discord' ? 'Join Discord' : modal.kind === 'instagram' ? 'Follow us on Instagram' : 'Bring your friends'}><Social kind={modal.kind} /></Sheet>
    case 'stats': return <Sheet title="Winter Fest right now" wide><Stats /></Sheet>
    case 'outfit': return <Sheet title={`${useStore.getState().players[modal.id]?.name ?? 'Their'}'s outfit`} wide><OutfitView id={modal.id} /></Sheet>
    case 'donate': return <Sheet title="Support tlangmi.co"><Donate /></Sheet>
    case 'jobs': return <Sheet title="Hnaruak"><Hnaruak /></Sheet>
    case 'tent': {
      const c = useStore.getState().camps.find((x) => x.id === modal.id)
      return <Sheet title={c?.shelter ? 'Shelter' : c && !isMine(c) ? `${c.name}'s camp` : 'Your camp'}><TentMenu id={modal.id} /></Sheet>
    }
    case 'shelter': return <Sheet title="Your shelter"><ShelterPlan /></Sheet>
    case 'floaty': return <Sheet title="On the floaty"><OnBoard /></Sheet>
    case 'fishStand': return <Sheet title="Sell your fish"><FishBuyer stand /></Sheet>
    case 'bucket': return <Sheet title="Fish bucket"><Bucket id={modal.id} /></Sheet>
    case 'pot': return <Sheet title="Zupui"><PotMenu id={modal.id} /></Sheet>
    case 'coffee': return <Sheet title="Coffee table"><CoffeeMenu id={modal.id} /></Sheet>
    case 'bonfire': return <Sheet title="Bonfire"><BonfireMenu id={modal.id} /></Sheet>
    case 'floor': return <Sheet title="Dance floor"><FloorGifts /></Sheet>
    case 'pile': return <Sheet title="Secondhand sale"><PileGame /></Sheet>
    case 'cafe': return <Sheet title="Thingpui Dawr"><CafeMenu /></Sheet>
    case 'api': return <Sheet title="Api Sipisial Ice Cream"><ApiStand /></Sheet>
    case 'ruai': return <Sheet title="Krismas Ruai"><RuaiCounter /></Sheet>
    case 'thleng': return <Sheet title="Dawhthlak Zan"><ThlengTable /></Sheet>
    case 'wall': return <Sheet title="Photo wall" wide><WallPhotos /></Sheet>
    case 'cat': return <Sheet title={CATS[modal.i].name}><CatMenu i={modal.i} /></Sheet>
    case 'clover': return <Sheet title={`${CLOVER_CARD.name} ${CLOVER_CARD.mark}`}><CloverMenu /></Sheet>
  }
}

const KEYS: [string, string][] = [
  ['W A S D or arrows', 'Walk'], ['Mouse', 'Look around. Rest it at the left or right side to keep turning'], ['U', 'Mouse look on or off. Off, drag to look around'], ['I', 'Hide all buttons, or bring them back. The chat stays'], ['`', 'FPV mode on or off: see through your own eyes'], ['Shift', 'Sprint'], ['Space', 'Jump. Hold for higher. At a rock or a cliff: climb it, and let go again'], ['E', 'Interact with what is near'], ['F or click', 'Use what you hold'], ['1 to 9', 'Hold an item (in arm mode: 1 primary, 2 melee)'], ['X', 'Arm mode on or off'], ['Y', 'Fly or land, as Lalruanga. Hold Space to rise'], ['J', 'Your skin\'s power. As Lalruanga, the spells: 1 to 6 to pick one, then click a player'], ['Q', 'Switch primary and melee'], ['R', 'Reload, or turn what you are moving at your camp'],
  ['Z or right click', 'Scope with a blaster'], ['B', 'Bag'], ['G', 'Emotes'], ['P', 'Phone'], ['C', 'Camera. While swimming: dive, and hold to go down'], ['M', 'Map'], ['N', 'Messages'], ['K', 'Contacts'], ['O', 'Saved looks'], ['V', 'Edit avatar'], ['Tab', 'Player list'],
  ['L', 'Phone flash'], ['Enter, T or /', 'Chat'], ['0', 'Fly your minimized drone again'], ['Esc', 'Close'], ['H', 'This list'],
]
function Keys() {
  return <dl className="keys">{KEYS.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl>
}

function Sheet({ title, children, wide, huge }: { title: string; children: React.ReactNode; wide?: boolean; huge?: boolean }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <section ref={ref} tabIndex={-1} className={huge ? 'sheet panel huge' : wide ? 'sheet panel wide' : 'sheet panel'} role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button className="icon-btn" aria-label="Close" onClick={close}><Icon n="close" /></button></header>
        {children}
      </section>
    </div>
  )
}

const CAT_DOING = { walk: 'is out on a stroll', groom: 'is busy grooming', sleep: 'is curled up asleep', sit: 'is sitting, watching the crowd' } as const
/** One of the fest's cats, from walking up to it: its photo and story, and things to do with it. */
function CatMenu({ i }: { i: number }) {
  const c = CATS[i]
  const doing = CAT_DOING[catNow[i].state]
  return (
    <>
      <div className="cat-bio">
        <img src={c.pic} alt={`${c.name}, the ${c.breed} cat`} width={512} height={512} />
        <div><b>{c.years}</b><small>{c.name} {doing}.</small></div>
      </div>
      <p className="cat-story">{c.bio.join('\n')}</p>
      <div className="menu">
        <button className="btn" onClick={() => { patCat(i); close(); toast(`${c.name} leans into your hand and purrs.`) }}>Pat {c.name}</button>
        <button className="btn" onClick={() => { feedCat(i); close(); toast(`${c.name} tucks into a bowl of fish.`) }}>Feed {c.name}</button>
        <button className="btn primary" onClick={() => { holdCat(i); toast(`You picked up ${c.name}. Put the phone away to set ${c.name} down.`) }}>Take a selfie holding {c.name}</button>
      </div>
    </>
  )
}

const CLOVER_DOING = { walk: 'is out for a walk on the hill', sniff: 'has found something to sniff at', flop: 'is having a rest', sit: 'is sitting, enjoying the view' } as const
/** Clover the bulldog, from walking up on the hill: photo and story, and things to do together. */
function CloverMenu() {
  const c = CLOVER_CARD
  const [doing] = useState(() => (clover.pose in CLOVER_DOING ? CLOVER_DOING[clover.pose as keyof typeof CLOVER_DOING] : 'is happy to see you'))
  const busy = isBusy() ? thrower() : null
  return (
    <>
      <div className="cat-bio">
        <img src={c.pic} alt={`${c.name}, the ${c.breed}`} width={512} height={512} />
        <div><b>{c.breed}</b><small>{c.from}</small><small>{c.name} {doing}.</small></div>
      </div>
      <p className="cat-story">{c.bio.join('\n\n')}</p>
      <div className="menu">
        <button className="btn primary" disabled={!!busy} onClick={startFetch}>{busy ? `Playing fetch with ${busy}` : 'Play fetch'}</button>
        <button className="btn" onClick={() => { patClover(); close(); toast(`${c.name} leans into your hand and wags all over.`) }}>Pat {c.name}</button>
        <button className="btn" onClick={() => { feedClover(); close(); toast(`${c.name} tucks into a bowl of food.`) }}>Feed {c.name}</button>
        <button className="btn" onClick={() => { holdClover(); toast(`You picked up ${c.name}. Put the phone away to set ${c.name} down.`) }}>Take a selfie holding {c.name}</button>
      </div>
    </>
  )
}

function PlayerMenu({ id }: { id: string }) {
  const p = useStore((s) => s.players[id])
  const busy = useStore((s) => s.links.some((l) => [l.leader, l.follower].some((x) => x === id || x === s.myId)))
  const saved = useStore((s) => !!p?.tag && s.contacts.some((c) => c.tag === p.tag))
  if (!p) return null
  const ask = (kind: LinkKind) => {
    send({ t: 'ask', kind, to: id })
    toast(`Asked ${p.name}. Waiting for a yes.`)
    close()
  }
  return (
    <Sheet title={p.name}>
      <FloorGiftFor id={id} name={p.name} />
      <div className="menu">
        <button className="btn" onClick={() => follow(id)}>Walk with them</button>
        {p.tag && <button className="btn" onClick={() => openProfile(p.tag)}>View profile</button>}
        <button className="btn" onClick={() => set({ modal: { k: 'outfit', id } })}>View outfit</button>
        <button className="btn" onClick={() => set({ modal: { k: 'give', to: id } })}>Give an item</button>
        <button className="btn" onClick={() => set({ modal: { k: 'skinFor', id } })}>Gift a skin</button>
        <button className="btn" disabled={busy} onClick={() => ask('dance')}>Ask to dance</button>
        <button className="btn" disabled={busy} onClick={() => ask('hands')}>Ask to hold hands</button>
        <button className="btn" disabled={busy} onClick={() => ask('carry')}>Ask to carry</button>
        {p.tag && <button className={saved ? 'btn' : 'btn primary'} onClick={() => toggleContact(p.tag, !saved, p.name)}>{saved ? 'Remove from contacts' : 'Save to contacts'}</button>}
        <button className="btn" onClick={() => openDmWith(id)}>Message</button>
        <button className="btn" onClick={() => set({ chatTo: id, phone: 'camera', modal: null })}>Send a snap</button>
        <button className="btn danger" onClick={() => { set({ modal: null, chatTo: null }); send({ t: 'unlink' }); block(tagOf(p), true, p.name) }}>Block</button>
      </div>
    </Sheet>
  )
}

/** The Mizo legend skins with their prices, to buy one for this player. */
function SkinFor({ id }: { id: string }) {
  const name = useStore((s) => s.players[id]?.name)
  const coins = useStore((s) => s.coins)
  if (!name) return <Sheet title="Gift a skin"><p>They have left the fest.</p></Sheet>
  return (
    <Sheet title={`Gift ${name} a skin`}>
      <p className="hint">You have {coins.toLocaleString('en-IN')} coins. You only pay if {name} accepts.</p>
      <ul className="skin-grid legends">
        {LEGENDS_BY_PRICE.map((l) => <li key={l}>
          <span className="show"><Figure look={LEGEND_LOOKS[l]} /></span>
          <b>{LEGENDS[l].name}</b>
          <GiftSkinButton id={l} to={id} label={LEGENDS[l].price.toLocaleString('en-IN')} />
        </li>)}
      </ul>
    </Sheet>
  )
}

function Give({ to, item }: { to?: string; item?: ItemId }) {
  const items = useStore((s) => s.items)
  const players = useStore((s) => s.players)
  const blocked = useStore((s) => s.blocked)
  const done = (id: string, i: ItemId) => { give(id, i); close() }
  if (to) {
    return (
      <Sheet title={`Give ${players[to]?.name ?? 'a friend'} something`}>
        <ul className="gifts">{items.filter((i) => !ITEM_PRICE[i] && i !== RUAI_PLATE).map((i) => <li key={i}><button onClick={() => done(to, i)}><ItemIcon item={i} size={40} /><b>{ITEMS[i].name}</b><small>{keepsCopy(i) ? 'You keep one too' : 'Leaves your bag'}</small></button></li>)}</ul>
      </Sheet>
    )
  }
  const near = Object.values(players).filter((p) => !blocked.includes(p.id) && ents.has(p.id) && Math.hypot(ents.get(p.id)!.pos.x - me.pos.x, ents.get(p.id)!.pos.z - me.pos.z) < 7.5)
  return (
    <Sheet title={`Give your ${ITEMS[item!].name.toLowerCase()}`}>
      <p>{near.length ? (keepsCopy(item!) ? 'You always have plenty of these, so you keep one too.' : 'It leaves your bag when they take it. You can find another where you got this one.') : 'Nobody is close enough. Walk up to someone and try again.'}</p>
      {near.length > 0 && <ul className="near">{near.map((p) => <li key={p.id}><button className="btn" onClick={() => done(p.id, item!)}><Face name={p.name} look={p.look} size={32} />{p.name}</button></li>)}</ul>}
    </Sheet>
  )
}

function Stall({ n }: { n: number }) {
  const s = useStore((x) => x.stalls.find((y) => y.n === n))
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const liked = useBiz((x) => (x.liked?.n === n ? x.liked : null))
  // Counted once a day for the owner's insights
  useEffect(() => { if (s) sendBiz({ do: 'visit', n }) }, [n, !!s])
  if (s) {
    const shown = all ? s.products : s.products.slice(0, 6)
    return (
      <Sheet title={s.name} wide>
        <div className="reach">
          <button className="btn like" aria-pressed={!!liked?.mine} aria-label={liked?.mine ? `Unlike this ${isStore(n) ? 'store' : 'stall'}` : `Like this ${isStore(n) ? 'store' : 'stall'}`} onClick={() => { sendBiz({ do: 'like', n, on: !liked?.mine }); blip('tap') }}><Icon n="heart" size={18} />{liked?.mine ? 'Liked' : 'Like'}{liked && liked.count > 0 && <span className="like-n">{liked.count.toLocaleString('en-IN')}</span>}</button>
          {s.phone && <a className="btn" href={`tel:${s.phone.replace(/[^+0-9]/g, '')}`}>Call</a>}
          {s.email && <a className="btn" href={`mailto:${s.email}`}>Email</a>}
          {s.instagram && <a className="btn" href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener nofollow">Instagram</a>}
          {s.website && <a className="btn" href={s.website} target="_blank" rel="noopener nofollow">Website</a>}
        </div>
        <div className="stall-top"><Pic src={s.logo} none={null} /><p>{s.tagline || plotFull(n)}</p></div>
        {s.about && <p className="stall-about">{s.about}</p>}
        {s.products.length > 0 && (
          <>
            {/* Two columns of cards. Tapping one opens it across both columns with the whole description */}
            <ul className="goods">{shown.map((p) => {
              const on = open === p.id
              return (
                <li key={p.id} className={on ? 'on' : undefined}>
                  <button aria-expanded={on} onClick={() => { if (!on) sendBiz({ do: 'view', n, product: p.id }); setOpen(on ? null : p.id) }}>
                    <Pic src={p.img} lazy none={<span className="noimg" aria-hidden="true">{p.name.slice(0, 1)}</span>} />
                    <span className="goods-text"><b>{p.name}</b>{p.paise !== null && <em>{rupees(p.paise)}</em>}{p.about && <small>{p.about}</small>}</span>
                  </button>
                  {p.cta && <a className="btn primary goods-cta" href={ctaHref(p.cta)} target={p.cta.kind === 'call' ? undefined : '_blank'} rel="noopener nofollow">{p.cta.label}</a>}
                </li>
              )
            })}</ul>
            {s.products.length > 6 && <button className="btn ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer products' : `Show all ${s.products.length} products`}</button>}
          </>
        )}
        <p className="hint">You deal with the business directly. Winter Fest does not take orders or payments for it.</p>
      </Sheet>
    )
  }
  return (
    <Sheet title={AD_HEADLINE}>
      <p>{plotFull(n)} is free. Put your brand on the {isStore(n) ? 'sign' : 'banner'}, show your products, and run ads on the stage screens and the drone show. This one is {stallFee(n + 1).toLocaleString('en-IN')} coins, given back if we cannot take you.</p>
      <button className="btn primary" onClick={() => set({ modal: { k: 'biz', slot: n + 1 }, phone: null })}>Rent {slotText(n + 1)}</button>
      <p className="hint">Rent it from the My stall app on your phone.</p>
    </Sheet>
  )
}

function Wish() {
  const wishes = useStore((s) => s.wishes)
  const [text, setText] = useState('')
  const [color, setColor] = useState<string>(CLOTH_COLORS[0])
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    send({ t: 'wish', text, color })
    blip('good')
    toast('Your wish is on the tree')
    setText('')
  }
  return (
    <Sheet title="Wishing tree">
      <form onSubmit={submit}>
        <label className="field"><span>Your wish</span><textarea rows={2} maxLength={WISH_MAX} value={text} placeholder="Everyone at the fest can read it" onChange={(e) => setText(e.target.value)} /></label>
        <div className="swatches">{CLOTH_COLORS.map((c, i) => <button key={c} type="button" style={{ background: c }} aria-label={`Bauble color ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)} />)}</div>
        <button className="btn primary" disabled={!text.trim()}>Hang it on the tree</button>
      </form>
      <ul className="wishes">{[...wishes].reverse().slice(0, 40).map((w) => <li key={w.id}><i style={{ background: w.color }} /><span>{w.text}<small>{w.name}</small></span></li>)}</ul>
    </Sheet>
  )
}

/** Kept while someone leaves to buy coins. */
let draft = ''
function Super() {
  const coins = useStore((s) => s.coins)
  const [text, setText] = useState(draft)
  const [tier, setTier] = useState<TierId>('spark')
  const [img, setImg] = useState<string | null>(null)
  const t = SUPER_TIERS.find((x) => x.id === tier)!
  const cost = t.coins
  const short = coins < cost
  const ready = text.trim() && (!t.needImg || img)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready) return
    if (short) return set({ modal: { k: 'coins' } })
    send({ t: 'super', text, tier, ...(t.img && img && { img }) })
    draft = ''
    close()
  }
  return (
    <Sheet title="Super chat" wide>
      <form onSubmit={submit}>
        <p>The drones draw your message across the sky, and it shows on the screens beside the stage.</p>
        <div className="tiers">
          {SUPER_TIERS.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === tier} style={{ '--c': x.color } as React.CSSProperties} onClick={() => setTier(x.id)}><b>{x.label}</b><span>{x.blurb}</span><span>{x.seconds} seconds</span><span>{x.coins} coins</span><small>{rupees(paiseFor(x.coins))}</small></button>
          ))}
        </div>
        <label className="field"><span>Message</span><input maxLength={SUPER_MAX} value={text} placeholder="Short messages read best" onChange={(e) => setText((draft = e.target.value))} /></label>
        {t.img && <SuperPicture img={img} setImg={setImg} optional={!t.needImg} />}
        {t.voice && <p className="hint">Everyone in the fest hears your message read out when it flies.</p>}
        <p className="hint">You have {coins.toLocaleString('en-IN')} coins. Everyone can see your message and picture, and blocked words are starred out. Admins take down pictures that break the rules.</p>
        <button className="btn primary" disabled={!ready}>{short ? 'Get coins to send it' : `Send for ${cost} coins`}</button>
      </form>
    </Sheet>
  )
}

function Arcade({ id }: { id: Exclude<GameId, 'invaders'> }) {
  const info = GAMES.find((g) => g.id === id)!
  const top = useStore((s) => s.scores[id]) ?? NO_SCORES
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'ready' | 'on' | 'over'>('ready')
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => loadLocal(`best_${id}`, 0))

  useEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, devicePixelRatio)
    c.width = GW * dpr
    c.height = GH * dpr
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    const game: Game = MAKE[id]()
    game.draw(g)
    if (state !== 'on') return
    send({ t: 'gameStart', game: id })
    const pad: Pad = { x: null, y: null, down: false, left: false, right: false, tap: false }
    const at = (e: PointerEvent) => { const r = rectOf(c); pad.x = ((e.clientX - r.left) / r.width) * GW; pad.y = ((e.clientY - r.top) / r.height) * GH }
    const pd = (e: PointerEvent) => { pad.tap = true; pad.down = true; at(e); c.setPointerCapture(e.pointerId) }
    const pu = (e: PointerEvent) => { at(e); pad.down = false }
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { pad.left = down; pad.x = null }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { pad.right = down; pad.x = null }
      else if (e.code === 'Space') { if (down && !e.repeat) pad.tap = true }
      else return
      e.preventDefault()
    }
    const kd = key(true)
    const ku = key(false)
    c.addEventListener('pointerdown', pd)
    c.addEventListener('pointermove', at)
    c.addEventListener('pointerup', pu)
    c.addEventListener('pointercancel', pu)
    addEventListener('keydown', kd)
    addEventListener('keyup', ku)
    let raf = 0
    let last = performance.now()
    let shown = 0
    let sentBlastScore = 0
    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000)
      last = now
      const alive = game.step(dt, pad)
      pad.tap = false
      game.draw(g)
      if (game.sound) { blip(game.sound); game.sound = null }
      if (game.score !== shown) {
        setScore((shown = game.score))
        if (id === BLAST.game && game.score > sentBlastScore) {
          sentBlastScore = game.score
          send({ t: 'score', game: id, score: game.score })
        }
      }
      if (alive) raf = requestAnimationFrame(loop)
      else {
        send({ t: 'score', game: id, score: game.score, final: true })
        setBest((b) => { const n = Math.max(b, game.score); saveLocal(`best_${id}`, n); return n })
        setState('over')
      }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      c.removeEventListener('pointerdown', pd)
      c.removeEventListener('pointermove', at)
      c.removeEventListener('pointerup', pu)
      c.removeEventListener('pointercancel', pu)
      removeEventListener('keydown', kd)
      removeEventListener('keyup', ku)
    }
  }, [state, id])

  return (
    <Sheet title={info.name} wide>
      <div className="arcade">
        <div className="cabinet">
          <canvas ref={canvas} />
          {state !== 'on' && (
            <div className="cabinet-over">
              {state === 'over' ? <><b>{score}</b><span>{score > 0 && score >= best ? 'New personal best' : `Your best is ${best}`}</span></> : <span>{info.blurb}</span>}
              <button className="btn primary" onClick={() => { setScore(0); setState('on') }}>{state === 'over' ? 'Play again' : 'Play'}</button>
            </div>
          )}
        </div>
        <div className="scores">
          <p className="now">Score <b>{score}</b></p>
          <p className="hint">{HOWTO[id]}</p>
          {id === BLAST.game ? <BlastBoard top={top} /> : <>
            <h3>High scores</h3>
            <ol>{top.length ? top.map((s, i) => <li key={i}><span>{s.name}</span><b>{s.score}</b></li>) : <li>Nobody yet. Be first!</li>}</ol>
          </>}
        </div>
      </div>
    </Sheet>
  )
}

const hourName = (h: number) => {
  const d = new Date(h * 3_600_000) // already shifted to India time, so read it as UTC
  const hr = (x: number) => `${x % 12 || 12}${x < 12 ? 'am' : 'pm'}`
  return `${d.getUTCDate()} ${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}, ${hr(d.getUTCHours())} to ${hr((d.getUTCHours() + 1) % 24)}`
}

/** Block Blast's board is an hourly challenge: the best signed-in score each hour wins coins, then it starts over. */
function BlastBoard({ top }: { top: { name: string; score: number }[] }) {
  const winners = useStore((s) => s.blastWinners)
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, BLAST.endOf(BLAST.hourOf(now)) - now)
  const mm = Math.floor(left / 60_000)
  const ss = String(Math.floor(left / 1000) % 60).padStart(2, '0')
  return (
    <>
      <p className="blast-prize"><Icon n="sky" size={18} />Win {BLAST.prize} coins: the top score each hour takes the prize!</p>
      <h3>Hourly challenge</h3>
      <p className="hint">Top score this hour wins <b>{BLAST.prize} coins</b>. Ends in <b>{mm}:{ss}</b>, then the board resets.</p>
      <ol>{top.length ? top.map((s, i) => <li key={i}><span>{s.name}</span><b>{s.score}</b></li>) : <li>Nobody yet this hour. Be first!</li>}</ol>
      <h3>Past winners</h3>
      <ol className="past">{winners.length ? winners.slice(0, 8).map((w) => <li key={w.hour}><span>{w.name} <small>{hourName(w.hour)}{w.streak > 1 ? ` · ${w.streak}-hour streak` : ''}</small></span><b>{w.score}</b></li>) : <li>No winners yet.</li>}</ol>
    </>
  )
}

/** The photobooth wall up close: every hung photo, newest first. Tap one to see it big. */
function WallPhotos() {
  const wall = useStore((s) => s.wall)
  const imgs = useStore((s) => s.wallImgs)
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => {
    for (const w of wall) if (!(w.id in imgs)) send({ t: 'wallGet', id: w.id })
  }, [wall, imgs])
  if (!wall.length) return <p>No photos on the wall yet. Take an official photo at the booth and hang it here.</p>
  const big = open === null ? null : wall.find((w) => w.id === open)
  if (big) {
    const i = wall.indexOf(big)
    const step = (d: number) => setOpen(wall[(i + d + wall.length) % wall.length].id)
    return (
      <div className="wall-big">
        {imgs[big.id] ? <img src={imgs[big.id]!} alt={`${big.name}'s photo`} /> : <p>Loading…</p>}
        <p><b>{big.name}</b> · {new Date(big.ts).toLocaleDateString([], { day: 'numeric', month: 'short' })}</p>
        <div className="row">
          <button className="btn" aria-label="Previous photo" onClick={() => step(-1)}><Icon n="back" size={18} /></button>
          <button className="btn" onClick={() => setOpen(null)}>All photos</button>
          <button className="btn" aria-label="Next photo" onClick={() => step(1)}><span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon n="back" size={18} /></span></button>
        </div>
      </div>
    )
  }
  return (
    <ul className="wall-grid">
      {wall.map((w) => (
        <li key={w.id}>
          <button onClick={() => setOpen(w.id)} aria-label={`Open ${w.name}'s photo`}>
            {imgs[w.id] ? <img src={imgs[w.id]!} alt="" loading="lazy" /> : <span className="wall-wait" />}
            <small>{w.name}</small>
          </button>
        </li>
      ))}
    </ul>
  )
}
