import { type ApiSales, donationCoins, paiseFor, type MusicState, type Sponsor, type Show, AD_TIERS, BOT_MODES, type BotMode, type Donation, type FestStats, MAX_BOTS, PARTY, ROOM, PLOTS, plotFull, plotName, isStore, slotText, rupees } from '@winter-fest/shared'
import { MainSponsor } from './MainSponsor.tsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { saveLocal } from '../lib/cookies.ts'
import { Field, SignIn, Sure, Tabs, check, useTask } from './bits.tsx'
import { Shows } from './Shows.tsx'
import { Riders } from './Riders.tsx'
import { type Business, type ProductRow, imageUrl, sb, useSession } from './sb.ts'

interface Row { id: number; name: string; text: string; ts: number }
interface Overview {
  online: number; found: number; places: number; limit: number; limitOn: boolean; telegram: boolean; telegramApprovals: boolean; shards: number; shop: string; supabase: boolean; stream: string | null; music?: MusicState; /** Missing from a server older than it. */ shows?: Show[]; live: boolean; chatOff: boolean; pin?: { text: string; name: string; ts: number } | null; otbPaused: boolean; noVehicles: boolean; bots: number; botMode: BotMode; testStalls: number[]
  stalls: { n: number; name: string; test: boolean; products: number }[]
  /** The first hundred that match the search. */
  players: { id: string; name: string; muted: boolean; wallet: string; coins: number }[]
  bans: { kind: string; name: string; ts: number; wallet: string }[]
  wishes: Row[]
  snaps: { id: number; name: string; caption: string; ts: number }[]
  wall?: { id: number; name: string; ts: number }[]
  supers: (Row & { tier: string; status: string })[]
  /** `twin` is one of the same size approved for this player meanwhile. Missing from a server older than it. */
  topups: { id: string; coins: number; paise: number; ts: number; name: string | null; email: string | null; wallet: string; twin?: string | null }[]
  biz?: {
    requests: Fee[]
    ads: { id: number; tier: string; text: string; from: number; until: number; shows?: number; stall: number | null }[]
    discord: string; donation: Donation; stats: FestStats
    /** Missing from a server older than it. */
    sponsor?: Sponsor | null
    /** Api's ice cream. Missing from a server older than it. */
    api?: ApiSales
    /** Charity gifts players say they made, waiting ones first. */
    gifts?: { id: string; name: string; rupees: number; ref: string; status: 'waiting' | 'done' | 'refused'; ts: number; anon?: number }[]
    /** One line for each person whose gifts were approved, biggest total first. */
    donors?: { uid: string; name: string; rupees: number; gifts: number; anon: number; ts: number }[]
  }
}
/** A stall fee paid in the game, by the business owner's account. */
interface Fee { biz?: string; sub: string; slot: number; paid: number; status: 'paid' | 'used' | 'refunded'; ts: number; name: string | null; email: string | null }
interface Person { wallet: string; name: string | null; email: string | null; seen: number | null; here: boolean; coins: number }
type Act = (body: object, done?: string) => void

const API = `/parties/${PARTY}/${ROOM}`
const KEY = 'wf_admin_key'
const MODES: Record<BotMode, string> = { wander: 'Explore attractions', gather: 'Crowd the stage', still: 'Stand still', fight: 'Gel fight' }
const when = (ts: number) => new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

export default function Admin() {
  const { session } = useSession()
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY) ?? '')
  const token = key || (session ? session.access_token : '')
  const out = () => {
    sessionStorage.removeItem(KEY)
    saveLocal('admin', false)
    setKey('')
    if (session) void sb!.auth.signOut()
  }
  if (session === null) return <p>Loading…</p>
  if (token) return <Panel key={key} token={token} out={out} reviews={Boolean(session)} />
  return <>{sb && <SignIn register={false} />}<KeyForm use={(k) => { sessionStorage.setItem(KEY, k); setKey(k) }} /></>
}

function KeyForm({ use }: { use: (k: string) => void }) {
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); use(String(new FormData(e.currentTarget).get('key')).trim()) }}>
      <h2>Use the admin key</h2>
      <Field label="Admin key" name="key" type="password" autoComplete="off" required hint="The ADMIN_TOKEN set on the server. It is forgotten when you close this tab." />
      <button className="btn">Continue</button>
    </form>
  )
}

const TABS = ['Coins', 'Tools', 'Players', 'Riders', 'Posts', 'Shops', 'Fest'] as const
function Panel({ token, out, reviews }: { token: string; out: () => void; reviews: boolean }) {
  const [o, setO] = useState<Overview | 'denied' | null>(null)
  const [offline, setOffline] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Coins')
  const { busy, run, note } = useTask()
  const [q, setQ] = useState('')
  const tok = useRef(token)
  tok.current = token
  const call = useCallback((path: string, init?: RequestInit) => fetch(API + path, { ...init, headers: { authorization: `Bearer ${tok.current}` } }), [])
  const load = useCallback(async () => {
    const r = await call(q ? `?q=${encodeURIComponent(q)}` : '').catch(() => null)
    setOffline(!r || (!r.ok && r.status !== 401))
    if (r?.status === 401) setO('denied')
    else if (r?.ok) {
      setO(await r.json() as Overview)
      saveLocal('admin', true)
      void import('../lib/biz.ts').then((b) => b.adminHello())
    }
  }, [call, q])
  useEffect(() => {
    void load()
    const t = setInterval(() => { if (!document.hidden) void load() }, 4000)
    return () => clearInterval(t)
  }, [load])
  const action = useCallback(async (body: object) => {
    const r = await call('', { method: 'POST', body: JSON.stringify(body) })
    const v = await r.json().catch(() => ({})) as { ok?: boolean; error?: string }
    if (!v.ok) throw new Error(v.error ?? (r.status === 401 ? 'You are signed out.' : 'The server refused that.'))
  }, [call])
  const act: Act = (body, done) => void run(async () => {
    await action(body)
    await load()
    return done
  })
  if (o === 'denied') return <><h3>No access</h3><p>{reviews ? 'This account is not an admin. Add it to the admins table in Supabase, as described in the README.' : 'That admin key is not right.'}</p><button className="btn primary" onClick={out}>Try another way</button></>
  if (!o) return <p>{offline ? 'The game server is not answering. Trying again…' : 'Loading…'}</p>
  return (
    <>
      <p>{o.online} {o.online === 1 ? 'player' : 'players'} here, room for {o.limit.toLocaleString('en-IN')}{o.limitOn ? ' (limit on)' : ''}{o.bots > 0 && `, plus ${o.bots} ${o.bots === 1 ? 'bot' : 'bots'}`}.{offline && ' The server stopped answering, so this may be old.'}</p>
      <Tabs all={TABS} tab={tab} pick={setTab} />
      {note}
      <fieldset disabled={busy} className="bare">
        {tab === 'Coins' ? <Coins o={o} act={act} find={async (w) => { const r = await call(`?people=${encodeURIComponent(w)}`); if (!r.ok) throw new Error('The server refused that.'); return (await r.json() as { people: Person[] }).people }} /> : tab === 'Tools' ? <Tools o={o} act={act} /> : tab === 'Players' ? <Players o={o} act={act} q={q} setQ={setQ} /> : tab === 'Riders' ? <Riders call={call} action={action} /> : tab === 'Posts' ? <Posts o={o} act={act} image={async (id) => (await (await call(`?snap=${id}`)).json() as { img: string | null }).img} hung={async (id) => (await (await call(`?wall=${id}`)).json() as { img: string | null }).img} /> : tab === 'Fest' ? <Fest o={o} act={act} /> : <Businesses o={o} action={action} reviews={reviews} />}
      </fieldset>
      <button className="btn" onClick={out}>Sign out</button>
    </>
  )
}

function Tools({ o, act }: { o: Overview; act: Act }) {
  const [n, setN] = useState(8)
  const [limit, setLimit] = useState(o.limit)
  const line = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const v = String(new FormData(e.currentTarget).get('v')).trim()
    e.currentTarget.reset()
    return v
  }
  return (
    <div className="cols">
      <section className="card">
        <h2>Drone camera</h2>
        <p className="small">Fly a camera anywhere over the fest, the park and the carnival, take snapshots and record video. Players have it too, as the Drone app on their phone, with videos of up to 2 minutes; yours have no limit. Your avatar waits where it is, and nobody else sees the drone. It glides slowly, like a film camera. The fest chat stays on your screen so you can read and write while you fly, but it is never in your snapshots or videos.</p>
        <button className="btn primary" onClick={() => void import('../lib/drone.ts').then((d) => d.startDrone())}>Fly the drone</button>
      </section>
      <section className="card">
        <h2>Server limit</h2>
        <p className="small">With the limit on, no more than this many players can be inside. Off means every shard's usual room ({o.places.toLocaleString('en-IN')}).</p>
        <div className="acts">
          <label className="toggle"><span><b>Limit players</b><small>{o.limitOn ? `The limit is on, at ${o.limit}.` : 'The limit is off.'}</small></span><input type="checkbox" checked={o.limitOn} onChange={(e) => act({ action: 'limit', on: e.target.checked, amount: limit }, 'The limit is updated.')} /></label>
          <label className="field num"><span>How many</span><input type="number" min={1} max={100000} value={limit} onChange={(e) => setLimit(Number(e.target.value))} /></label>
          <button className="btn primary" disabled={!o.limitOn} onClick={() => act({ action: 'limit', on: true, amount: limit }, 'The limit is updated.')}>Save</button>
        </div>
        <p className="small">Telegram alerts: {o.telegram ? 'on. Top-up and stall requests reach you in chat.' : 'off. Set TELEGRAM_BOT and TELEGRAM_CHAT on the server.'}</p>
        <p className="small">Telegram approval keys: {o.telegramApprovals ? 'set. Complete webhook and Supabase setup in docs/telegram.md.' : 'missing. Add TELEGRAM_WEBHOOK_SECRET and TELEGRAM_APPROVAL_SECRET; for a group chat, also set TELEGRAM_ADMIN_IDS.'}</p>
      </section>
      <section className="card">
        <h2>Bot players</h2>
        <p className="small">{o.bots} of {MAX_BOTS} here. Exploring bots visit the arcade, rewards, stalls, wishing tree, park and carnival. They cheer, dance, chat, and respond to players.</p>
        <div className="acts"><label className="field num"><span>How many</span><input type="number" min={1} max={MAX_BOTS} value={n} onChange={(e) => setN(Number(e.target.value))} /></label>
          <button className="btn primary" disabled={o.bots >= MAX_BOTS || n < 1} onClick={() => act({ action: 'bots', amount: n }, 'Bots added.')}>Add bots</button>
          <button className="btn danger" disabled={!o.bots} onClick={() => act({ action: 'clearBots' }, 'Bots removed.')}>Remove all</button></div>
        <div className="seg" role="group" aria-label="What bots do">{BOT_MODES.map((m) => <button key={m} aria-pressed={o.botMode === m} onClick={() => act({ action: 'botMode', id: m })}>{MODES[m]}</button>)}</div>
      </section>
      <section className="card">
        <h2>Test stalls</h2>
        <p className="small">Tap a stall, or an RN store in Ramhlun North, to put a sample shop there or take it away. Stalls with a real business are not touched.</p>
        <div className="stalls">{PLOTS.map((p, i) => {
          if (!p) return null
          const s = o.stalls.find((x) => x.n === i)
          const on = o.testStalls.includes(i)
          return <button key={i} aria-pressed={on} disabled={s !== undefined && !s.test} onClick={() => act({ action: 'testStall', id: i + 1, on: !on })}><b>{isStore(i) ? `RN ${plotName(i).slice(6)}` : i + 1}</b><small>{s ? s.name : 'Empty'}</small></button>
        })}</div>
        <div className="acts"><button className="btn" onClick={() => act({ action: 'testStall', id: 'all' }, 'Every empty stall has a sample shop.')}>Fill all</button><button className="btn" disabled={!o.testStalls.length} onClick={() => act({ action: 'testStall', id: 'all', on: false }, 'Sample shops removed.')}>Clear all</button></div>
      </section>
      <section className="card">
        <h2>Announce</h2>
        <form className="line" onSubmit={(e) => { const text = line(e); if (text) act({ action: 'announce', text }, 'Everyone in the fest can see it.') }}><input name="v" aria-label="Announcement" maxLength={200} placeholder="The next set starts in 5 minutes" required /><button className="btn primary">Send</button></form>
        <h2>Pinned in chat</h2>
        <p className="small">Stays at the top of everyone's chat until you take it down. In the game you can also tap the pin on any chat line, or type /pin your message.</p>
        {o.pin && <div className="row"><p>📌 {o.pin.name && <b>{o.pin.name}: </b>}{o.pin.text}</p><button className="btn" onClick={() => act({ action: 'pin', on: false }, 'Unpinned.')}>Unpin</button></div>}
        <form className="line" onSubmit={(e) => { const text = line(e); if (text) act({ action: 'pin', text }, 'Pinned at the top of everyone\'s chat.') }}><input name="v" aria-label="Message to pin" maxLength={160} placeholder="Welcome! Live music starts at 7 PM" required /><button className="btn primary">{o.pin ? 'Replace' : 'Pin'}</button></form>
        <div className="row"><p>Public chat is {o.chatOff ? 'paused' : 'on'}.</p><button className="btn" onClick={() => act({ action: 'chat', on: o.chatOff })}>{o.chatOff ? 'Resume chat' : 'Pause chat'}</button></div>
      </section>
      <Shows shows={o.shows} act={act} />
      <section className="card">
        <h2>Ramhlun North kawnchei</h2>
        <p className="small">The No Vehicle Zone fills the street with a crowd on foot. Riders and scooters stay out, deliveries and rides meet at the entrances, signs go up there, and store owners stand outside with their products on the footpath. OTB dances in the middle of the street, with soft music. The crowd is only for show: it is not in the online count and does not chat.</p>
        <div className="row"><p>No Vehicle Zone is {o.noVehicles ? 'on' : 'off'}.</p><button className="btn" onClick={() => act({ action: 'noVehicles', on: !o.noVehicles }, o.noVehicles ? 'Vehicles may come in again.' : 'Ramhlun North is a No Vehicle Zone now.')}>{o.noVehicles ? 'Turn off' : 'Turn on'}</button></div>
      </section>
      <section className="card">
        <h2>Stage and sky</h2>
        <p>{o.stream ? `Playing a video you picked (${o.stream}).` : o.live ? 'Showing the Mark Events live stream.' : 'Mark Events is not live, so its latest videos are playing.'}</p>
        <div className="row"><p>OTB performance is {o.otbPaused ? 'paused' : 'scheduled'}.</p><button className="btn" onClick={() => act({ action: 'otb', on: !o.otbPaused }, o.otbPaused ? 'OTB performance resumed.' : 'OTB performance paused.')}>{o.otbPaused ? 'Resume OTB' : 'Pause OTB'}</button></div>
        {o.stream && <button className="btn" onClick={() => act({ action: 'stream' }, 'The stage follows the channel again.')}>Back to the channel</button>}
        {o.music?.now && <p className="small">A player's music request is on: {o.music.now.title || o.music.now.vid}, from {o.music.now.name}. <button className="btn" onClick={() => act({ action: 'musicSkip' }, 'Request skipped.')}>Skip it</button></p>}
        <form className="field" onSubmit={(e) => { const id = line(e); act({ action: 'stream', id }, 'The stage changed for everyone.') }}><span>Play another YouTube link or video ID</span><div className="line"><input name="v" aria-label="YouTube link or video ID" placeholder="https://youtube.com/watch?v=…" required /><button className="btn primary">Play</button></div></form>
        <form className="field" onSubmit={(e) => { const text = line(e); if (text) act({ action: 'testSuper', text }, 'The drones will write it next.') }}><span>Free test super chat</span><div className="line"><input name="v" aria-label="Super chat text" maxLength={48} required /><button className="btn primary">Fly it</button></div></form>
      </section>
    </div>
  )
}

/** Top-ups waiting for a look at the bank app, and coins for anybody who ever came in. */
function Coins({ o, act, find }: { o: Overview; act: Act; find: (q: string) => Promise<Person[]> }) {
  const [q, setQ] = useState('')
  const [people, setPeople] = useState<Person[] | null>(null)
  const { run, note } = useTask()
  const search = () => void run(async () => setPeople(q.trim() ? await find(q.trim()) : null))
  return (
    <>
      <section className="card">
        <h2>Give coins</h2>
        <form className="line" onSubmit={(e) => { e.preventDefault(); search() }}><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email, name or wallet ID" aria-label="Email, name or wallet ID" required /><button className="btn primary">Find</button></form>
        {note}
        {people?.length === 0 && <p className="small">Nobody found. People show up here once they have been inside.</p>}
        <ul className="list">{people?.map((p) => (
          <li key={p.wallet}><div><b>{p.name ?? 'No name yet'}</b>{p.here && <em className="on">Here now</em>}<small>{p.email ?? 'No ID, plays as a guest'}</small><small>Wallet {p.wallet}, {p.coins.toLocaleString('en-IN')} coins{p.seen ? `, last seen ${when(p.seen)}` : ''}</small></div>
            <form className="line" onSubmit={(e) => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('n')); if (n) { act({ action: 'coins', id: p.wallet, amount: n }, `${n} coins for ${p.name ?? p.wallet}.`); setPeople((l) => l && l.map((x) => (x === p ? { ...p, coins: Math.max(0, p.coins + n) } : x))) } e.currentTarget.reset() }}><input name="n" type="number" step={1} aria-label={`Coins for ${p.name ?? p.wallet}`} placeholder="Coins, minus to take" required /><button className="btn">Give</button></form></li>
        ))}</ul>
      </section>
      <section className="card">
        <h2>Top-ups to check</h2>
        <p className="small">Match the code in the WhatsApp message and the amount in your bank app, then approve. Approve only once you can see the money.</p>
        {!o.topups.length && <p className="small">None waiting.</p>}
        <ul className="list">{o.topups.map((t) => (
          <li key={t.id}><div><b>{t.id}, {rupees(t.paise)}</b><small>{t.coins} coins for {t.name ?? 'a player'}, {t.email ?? `wallet ${t.wallet}`}</small><small>{when(t.ts)}</small>{t.twin && <small><b>Probably a duplicate.</b> {t.twin}, for the same amount, was approved after this was sent. Refuse this one unless they paid twice.</small>}</div>
            <div className="acts"><Sure label={`Approve ${t.coins} coins`} ask={t.twin ? 'They paid twice. Add coins' : 'Money is in. Add coins'} onClick={() => act({ action: 'topup', id: t.id, on: true }, `${t.coins} coins added for ${t.name ?? t.wallet}.`)} /><Sure label="Refuse" ask="Tap to refuse" onClick={() => act({ action: 'topup', id: t.id, on: false }, 'Top-up refused.')} /></div></li>
        ))}</ul>
      </section>
      {o.biz?.api && <ApiIce a={o.biz.api} />}
      <Charity o={o} act={act} />
    </>
  )
}

/** What Api's ice cream has sold for, which is hers. Gifts to her UPI never pass through the game. */
function ApiIce({ a }: { a: ApiSales }) {
  const n = (v: number) => v.toLocaleString('en-IN')
  return (
    <section className="card">
      <h2>Api Sipisial Ice Cream</h2>
      <p className="small">Everything here goes to Api. Rupees are at the top-up rate, and some of the coins may have been free ones. Money sent to her UPI goes straight to her bank and is not counted here.</p>
      <dl className="stats">{([['Sold', n(a.sold)], ['Coins for Api', n(a.coins)], ['Worth', rupees(paiseFor(a.coins))], ['Sold today', n(a.soldToday)], ['Coins today', n(a.coinsToday)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {!a.sold && <p className="small">None sold yet.</p>}
      {a.recent.length > 0 && <details open><summary>Newest purchases</summary><ul className="list">{a.recent.map((r) => <li key={r.id}><div><b>{r.name ?? 'No name'}, {n(r.coins)} coins</b><small>{when(r.ts)}</small></div></li>)}</ul></details>}
      {a.buyers.length > 0 && <details><summary>{a.buyers.length} {a.buyers.length === 1 ? 'buyer' : 'buyers'}</summary><ul className="list">{a.buyers.map((b) => <li key={b.wallet}><div><b>{b.name ?? 'No name'}, {n(b.coins)} coins</b><small>{b.sold} ice {b.sold === 1 ? 'cream' : 'creams'} · wallet {b.wallet} · last {when(b.ts)}</small></div></li>)}</ul></details>}
    </section>
  )
}

/** Charity gifts work like top-ups: check the bank app, then approve. Below, everyone who gave. */
function Charity({ o, act }: { o: Overview; act: Act }) {
  const b = o.biz
  if (!b) return null
  const waiting = (b.gifts ?? []).filter((g) => g.status === 'waiting')
  const done = (b.gifts ?? []).filter((g) => g.status !== 'waiting').slice(0, 30)
  const donors = b.donors ?? []
  const total = donors.reduce((a, x) => a + x.rupees, 0)
  const who = (g: { name: string; anon?: number }) => (g.anon ? `${g.name} (anonymous)` : g.name)
  return (
    <>
      <section className="card">
        <h2>Donations to check</h2>
        <p className="small">Find the UPI reference in the bank app before approving. Approving adds the gift to the booth total, announces it to everyone (as "Someone" for anonymous gifts), and gives the donor {donationCoins(100)} coins per ₹100, the top-up rate.</p>
        {!waiting.length && <p className="small">None waiting.</p>}
        <ul className="list">{waiting.map((g) => (
          <li key={g.id}><div><b>{g.id}, ₹{g.rupees.toLocaleString('en-IN')}</b><small>From {who(g)} · UPI ref {g.ref}</small><small>{when(g.ts)}</small></div>
            <div className="acts"><Sure label="Money arrived" ask="Money is in. Approve" onClick={() => act({ action: 'donate', id: g.id, on: true }, `${g.name}'s gift is approved and announced.`)} /><Sure label="Not found" ask="Tap to refuse" onClick={() => act({ action: 'donate', id: g.id, on: false }, 'Gift refused.')} /></div></li>
        ))}</ul>
      </section>
      <section className="card">
        <h2>Donors</h2>
        <p className="small">{donors.length ? `${donors.length} ${donors.length === 1 ? 'person has' : 'people have'} given ₹${total.toLocaleString('en-IN')} through the game.` : 'Nobody has had a gift approved yet.'} Names marked anonymous are hidden from players.</p>
        <ul className="list">{donors.map((d) => (
          <li key={d.uid}><div><b>{d.name}, ₹{d.rupees.toLocaleString('en-IN')}</b><small>{d.gifts} {d.gifts === 1 ? 'gift' : 'gifts'}{d.anon ? `, ${d.anon === d.gifts ? 'all' : d.anon} anonymous` : ''} · last {when(d.ts)}</small></div></li>
        ))}</ul>
        {done.length > 0 && <details><summary>Recent decisions</summary><ul className="list">{done.map((g) => <li key={g.id}><div><b>{g.id}, ₹{g.rupees.toLocaleString('en-IN')} from {who(g)}</b><small>{g.status === 'done' ? 'Approved' : 'Refused'} · UPI ref {g.ref} · {when(g.ts)}</small></div></li>)}</ul></details>}
      </section>
    </>
  )
}

function Players({ o, act, q, setQ }: { o: Overview; act: Act; q: string; setQ: (q: string) => void }) {
  const people = o.players
  return (
    <>
      <section className="card">
        <h2>In the fest now</h2>
        {(o.online > 8 || q) && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search players by name" />}
        {!people.length && <p className="small">{q ? 'Nobody here has that name.' : 'Nobody is here. Bots are not listed.'}</p>}
        {o.found > people.length && <p className="small">Showing {people.length} of {o.found}. Search to find someone.</p>}
        <ul className="list">{people.map((p) => (
          <li key={p.id}><div><b>{p.name}</b>{p.muted && <em>Muted</em>}<small>Wallet {p.wallet}, {p.coins} coins</small></div>
            <div className="acts">
              <button className="btn" onClick={() => act({ action: 'mute', id: p.id, on: !p.muted }, p.muted ? `${p.name} can post again.` : `${p.name} is muted.`)}>{p.muted ? 'Unmute' : 'Mute'}</button>
              <button className="btn" onClick={() => act({ action: 'kick', id: p.id }, `${p.name} was sent out and can come back.`)}>Kick</button>
              <Sure label="Ban" ask="Tap to ban" onClick={() => act({ action: 'ban', id: p.id }, `${p.name} is banned.`)} />
            </div>
            <form className="line" onSubmit={(e) => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('n')); if (n) act({ action: 'coins', id: p.wallet, amount: n }, `${n} coins for ${p.name}.`); e.currentTarget.reset() }}><input name="n" type="number" step={1} aria-label={`Coins for ${p.name}`} placeholder="Coins, minus to take" required /><button className="btn">Give</button></form></li>
        ))}</ul>
      </section>
      <section className="card">
        <h2>Banned and muted</h2>
        <p className="small">This works by browser, so someone who clears their cookies can get back in.</p>
        <ul className="list">{o.bans.map((b) => <li key={b.wallet + b.kind}><div><b>{b.name}</b><em>{b.kind === 'ban' ? 'Banned' : 'Muted'}</em><small>{when(b.ts)}, wallet {b.wallet}</small></div><button className="btn" onClick={() => act({ action: 'unban', id: b.wallet }, `${b.name} is cleared.`)}>Lift</button></li>)}</ul>
      </section>
    </>
  )
}

function Posts({ o, act, image, hung }: { o: Overview; act: Act; image: (id: number) => Promise<string | null>; hung: (id: number) => Promise<string | null> }) {
  const supers = o.supers.filter((s) => s.status === 'approved' || s.status === 'pending')
  return (
    <div className="cols">
      <section className="card"><h2>Public snaps</h2><p className="small">Private snaps are not shown here.</p>
        {!o.snaps.length && <p className="small">None in the last day.</p>}
        <ul className="list">{o.snaps.map((s) => <li key={s.id}><Thumb id={s.id} image={image} /><div><b>{s.name}</b><small>{s.caption || when(s.ts)}</small></div><button className="btn danger" onClick={() => act({ action: 'removeSnap', id: s.id }, 'Snap removed.')}>Remove</button></li>)}</ul></section>
      <section className="card"><h2>Photobooth wall</h2>
        {!o.wall?.length && <p className="small">Nothing hung up yet.</p>}
        <ul className="list">{(o.wall ?? []).map((s) => <li key={s.id}><Thumb id={s.id} image={hung} /><div><b>{s.name}</b><small>{when(s.ts)}</small></div><button className="btn danger" onClick={() => act({ action: 'removeWall', id: s.id }, 'Photo taken down.')}>Remove</button></li>)}</ul></section>
      <section className="card"><h2>Super chats</h2>
        {!supers.length && <p className="small">None yet.</p>}
        <ul className="list">{supers.map((s) => <li key={s.id}><div><b>{s.text}</b><small>{s.name}, {when(s.ts)}</small></div><Sure label="Remove" ask="Tap to remove" onClick={() => act({ action: 'removeSuper', id: s.id }, 'Super chat removed.')} /></li>)}</ul></section>
      <section className="card"><h2>Wishes</h2>
        {!o.wishes.length && <p className="small">None yet.</p>}
        <ul className="list">{o.wishes.map((w) => <li key={w.id}><div><b>{w.text}</b><small>{w.name}, {when(w.ts)}</small></div><button className="btn danger" onClick={() => act({ action: 'removeWish', id: w.id }, 'Wish removed.')}>Remove</button></li>)}</ul></section>
    </div>
  )
}
function Thumb({ id, image }: { id: number; image: (id: number) => Promise<string | null> }) {
  const [src, setSrc] = useState<string | null>(null)
  const get = useRef(image)
  useEffect(() => { void get.current(id).then(setSrc, () => {}) }, [id])
  return src ? <img src={src} alt="" /> : <span className="noimg" />
}

type Full = Business & { products: ProductRow[] }
function Businesses({ o, action, reviews }: { o: Overview; action: (body: object) => Promise<void>; reviews: boolean }) {
  const [list, setList] = useState<Full[] | null>(null)
  const { run, note } = useTask()
  const load = useCallback(async () => {
    const r = check(await sb!.from('businesses').select('*, products(*)').order('created_at', { ascending: false }))
    const order = { pending: 0, approved: 1, suspended: 2, rejected: 3 }
    setList((r.data as Full[]).sort((a, b) => order[a.status] - order[b.status]))
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (reviews) void run(load) }, [reviews, load])
  if (!sb || !o.supabase) return <section className="card"><h2>Businesses</h2><p>Supabase is not connected yet. The README says how.</p></section>
  if (!reviews) return <section className="card"><h2>Businesses</h2><p>To review businesses, sign out and sign in with your admin account instead of the key.</p></section>
  // Keyed by business; a fee paid before one account could run several stalls is keyed by the owner
  const fees = new Map((o.biz?.requests ?? []).map((f) => [f.biz ?? f.sub, f]))
  const feeOf = (b: Business) => fees.get(b.id) ?? fees.get(b.owner)
  const review = (b: Full, status: string, stall: number | null, text: string) => void run(async () => {
    const r = await sb!.rpc('review_business', { business_id: b.id, new_status: status, new_stall: stall, new_note: text })
    if (r.error) throw new Error(r.error.code === '23505' ? `${plotFull(stall! - 1)} is already taken.` : r.error.code === '23514' ? `${plotFull(stall! - 1)} is over the limit the database still has. Run the newest migration in supabase/migrations, see docs/supabase.md.` : r.error.message)
    // An approval uses the stall fee up; turning a request down gives it back
    const fee = feeOf(b)
    if (fee?.status === 'paid' && status === 'approved' && stall) await action({ action: 'stallFee', id: fee.biz ?? fee.sub, owner: b.owner, on: true })
    if (fee?.status === 'paid' && status === 'rejected') await action({ action: 'stallFee', id: fee.biz ?? fee.sub, owner: b.owner, on: false })
    // Refresh only after the review and fee settlement complete, so the game server sees the final approved stall.
    await action({ action: 'refreshStalls' })
    await load()
    return `${b.name} is updated.`
  })
  const taken = new Set(list?.map((b) => b.stall))
  return <>{note}{list?.length === 0 && <section className="card"><p>No business has registered yet. They sign up in the My stall app.</p></section>}<div className="cols">{list?.map((b) => <Review key={b.id + b.status + b.stall} b={b} fee={feeOf(b)} taken={taken} review={review} />)}</div></>
}
function Review({ b, fee, taken, review }: { b: Full; fee?: Fee; taken: Set<number | null | undefined>; review: (b: Full, status: string, stall: number | null, note: string) => void }) {
  const [stall, setStall] = useState(b.stall ? String(b.stall) : fee?.status === 'paid' && !taken.has(fee.slot) ? String(fee.slot) : '')
  const [text, setText] = useState(b.note)
  const go = (status: string) => () => review(b, status, stall ? Number(stall) : null, text.trim())
  return (
    <section className="card">
      <div className="who">{b.logo_path && <img src={imageUrl(b.logo_path)} alt="" />}<div><h2>{b.name}</h2><small>{b.tagline}</small></div><span className={`status ${b.status}`}>{b.status}{b.stall ? `, ${slotText(b.stall)}` : ''}</span></div>
      {b.about && <p className="pre">{b.about}</p>}
      {b.status !== 'approved' && <p className={fee?.status === 'paid' ? 'note' : 'note bad'}>{fee?.status === 'paid' ? `Paid the ${fee.paid} coin stall fee and asked for ${slotText(fee.slot)}.` : fee?.status === 'refunded' ? 'Their stall fee was given back. They have not paid again.' : 'Has not paid the stall fee yet. You can still approve.'}</p>}
      <dl>{([['Contact', b.contact_name], ['Address', b.address], ['Phone', b.phone], ['Email', b.email], ['Website', b.website], ['Instagram', b.instagram], ['Registered', when(Date.parse(b.created_at))]] as const).map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <details><summary>{b.products.length} {b.products.length === 1 ? 'product' : 'products'}</summary><ul className="list">{b.products.map((p) => <li key={p.id}>{p.image_path ? <img src={imageUrl(p.image_path)} alt="" /> : <span className="noimg" />}<div><b>{p.name}</b><small>{[p.price_paise !== null && rupees(p.price_paise), p.about, !p.available && 'Hidden'].filter(Boolean).join(', ')}</small></div></li>)}</ul></details>
      <div className="two">
        <label className="field"><span>Stall</span><select value={stall} onChange={(e) => setStall(e.target.value)}><option value="">No stall yet</option>{PLOTS.map((p, i) => p && <option key={i} value={i + 1} disabled={taken.has(i + 1) && b.stall !== i + 1}>{plotFull(i)}{taken.has(i + 1) && b.stall !== i + 1 ? ' (taken)' : ''}</option>)}</select></label>
        <Field label="Message to the owner" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="acts">
        <button className="btn primary" onClick={go('approved')}>{b.status === 'approved' ? 'Save' : 'Approve'}</button>
        {b.status === 'pending' && <button className="btn danger" onClick={go('rejected')}>{fee?.status === 'paid' ? 'Reject and refund' : 'Reject'}</button>}
        {b.status === 'approved' && <button className="btn danger" onClick={go('suspended')}>Suspend</button>}
      </div>
    </section>
  )
}

/** Ads, the Discord link, the charity booth and the numbers on the stats board. */
function Fest({ o, act }: { o: Overview; act: Act }) {
  const b = o.biz
  if (!b) return <section className="card"><p>The game server is older than this page. Deploy again to see this.</p></section>
  const d = b.donation
  const st = b.stats
  return (
    <div className="cols">
      <section className="card">
        <h2>Right now</h2>
        <dl className="stats">{([['Here now', st.online], ['Most today', st.peak], ['Came today', st.today], ['Ever', st.visitors], ['IDs', st.accounts], ['Wishes', st.wishes], ['Wishes today', st.wishesToday], ['Super chats today', st.supersToday], ['Live stalls', st.stalls]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.toLocaleString('en-IN')}</dd></div>)}</dl>
      </section>
      {b.sponsor === undefined ? <section className="card"><h2>Main sponsor</h2><p className="small">The game server is older than this page. Deploy again to set the main sponsor.</p></section> : <MainSponsor s={b.sponsor} act={act} />}
      <section className="card">
        <h2>Support booth</h2>
        <form className="bare" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? '').trim(); act({ action: 'donation', donation: { cause: v('cause'), about: v('about'), raised: Number(v('raised')), goal: Number(v('goal')), donors: Number(v('donors')), upi: v('upi'), payee: v('payee') } }, 'The booth is updated for everyone.') }}>
          <Field label="Cause" name="cause" defaultValue={d.cause} maxLength={60} required />
          <Field label="A line about it" name="about" defaultValue={d.about} maxLength={200} />
          <div className="two"><Field label="Raised, in rupees" name="raised" type="number" min={0} step={1} defaultValue={d.raised} required /><Field label="Goal, in rupees" name="goal" type="number" min={1} step={1} defaultValue={d.goal} required /></div>
          <Field label="Donors" name="donors" type="number" min={0} step={1} defaultValue={d.donors} required />
          <div className="two"><Field label="UPI ID for the QR" name="upi" defaultValue={d.upi} required /><Field label="Name on the UPI account" name="payee" defaultValue={d.payee} required /></div>
          <p className="small">Check your bank app and type the totals here. Donations go straight to that UPI ID; the game never touches them.</p>
          <button className="btn primary">Save</button>
        </form>
      </section>
      <section className="card">
        <h2>Discord banner</h2>
        <p className="small">Players get coins once for opening the invite. Without a link the banner says the server is coming soon.</p>
        <form className="line" onSubmit={(e) => { e.preventDefault(); act({ action: 'discord', text: String(new FormData(e.currentTarget).get('v') ?? '') }, 'The Discord link is updated.') }}><input name="v" aria-label="Discord invite link" defaultValue={b.discord} placeholder="https://discord.gg/…" /><button className="btn primary">Save</button></form>
        <p className="small">Opens a Join Discord pop-up for everyone in the fest right now. People in a match or with pop-ups off get a banner and a chat line instead.</p>
        <button className="btn" disabled={!b.discord} onClick={() => act({ action: 'discordPop' }, 'The Join Discord pop-up went out to everyone.')}>Send Join Discord pop-up</button>
      </section>
      <section className="card">
        <h2>Ads running</h2>
        {!b.ads.length && <p className="small">None right now. Businesses buy them in My stall.</p>}
        <ul className="list">{b.ads.map((a) => <li key={a.id}><div><b>{a.stall ? plotFull(a.stall - 1) : 'Stall ?'}, {AD_TIERS.find((t) => t.id === a.tier)?.label ?? a.tier}</b><small>{a.text || 'Name and logo only'}</small><small>{when(a.from)} to {when(a.until)}{a.shows ? `, shown ${a.shows.toLocaleString('en-IN')} times` : ''}</small></div><Sure label="Take down" ask="Tap to take down and refund the rest" onClick={() => act({ action: 'removeAd', id: a.id }, 'Ad taken down, unused hours refunded.')} /></li>)}</ul>
      </section>
      <section className="card">
        <h2>Stall fees</h2>
        {!b.requests.length && <p className="small">Nobody has paid one yet.</p>}
        <ul className="list">{b.requests.map((f) => <li key={f.biz ?? f.sub}><div><b>{f.name ?? 'Unknown'}, {slotText(f.slot)}</b><small>{f.email ?? f.sub}</small><small>{f.paid} coins, {f.status === 'paid' ? 'waiting for review' : f.status === 'used' ? 'approved' : 'refunded'}, {when(f.ts)}</small></div>{f.status === 'paid' && <Sure label="Refund" ask="Tap to give the coins back" onClick={() => act({ action: 'stallFee', id: f.biz ?? f.sub, on: false }, 'Fee refunded.')} />}</li>)}</ul>
      </section>
    </div>
  )
}
