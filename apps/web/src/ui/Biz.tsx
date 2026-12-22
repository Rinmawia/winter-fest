import { API, DONATE_MAX, DONATE_MIN, DONATION_BOOTH, donationCoins, INSTAGRAM_URL, SHARE_TEXT, SHARE_URL, SOCIAL_REWARD, SOCIAL_SPOTS, STATS_KIOSK, SUPER_IMG_MAX, SUPER_IMG_PX, TREE_STATS, type SocialKind, before, donateLink } from '@winter-fest/shared'
import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { sendBiz, useBiz } from '../lib/biz.ts'
import { checkImage } from '../lib/nsfw.ts'
import { type Modal, set, toast, useStore } from '../lib/store.ts'

/** The Discord, share and Instagram banners: SOCIAL_REWARD coins, once each, for anyone with an ID. */
export function Social({ kind }: { kind: SocialKind }) {
  const account = useStore((s) => s.account)
  const discord = useBiz((s) => s.discord)
  const got = useBiz((s) => s.claimed.includes(kind))
  const claim = () => { if (account && !got) sendBiz({ do: 'social', kind }) }
  const reward = got ? <p className="note" role="status">You already got your {SOCIAL_REWARD} coins for this. Thank you!</p>
    : account ? <p>Get <b>{SOCIAL_REWARD} coins</b> the first time.</p>
    : <><p>Create an ID to get <b>{SOCIAL_REWARD} coins</b> for this.</p><button className="btn" onClick={() => set({ modal: { k: 'account', why: `Create an ID to collect ${SOCIAL_REWARD} coins.` } })}>Create ID</button></>
  if (kind === 'discord') {
    return (
      <>
        <p>Meet the crowd, hear about the next shows first, and tell us what to build next.</p>
        {reward}
        {discord ? <a className="btn primary" href={discord} target="_blank" rel="noopener" onClick={claim}>Join Discord</a> : <p className="hint">The server opens soon. Come back to this banner later.</p>}
      </>
    )
  }
  if (kind === 'instagram') {
    return (
      <>
        <p>Follow tlangmi on Instagram for photos from the fest, show news and giveaways.</p>
        {reward}
        <a className="btn primary" href={INSTAGRAM_URL} target="_blank" rel="noopener" onClick={claim}>Follow @tlangmi.co</a>
      </>
    )
  }
  const share = async () => {
    try {
      await navigator.share({ title: 'Winter Fest', text: SHARE_TEXT, url: SHARE_URL })
      claim()
    } catch { /* closed without sharing */ }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT} ${SHARE_URL}`)
      toast('Link copied. Paste it to your friends.')
      claim()
    } catch { toast('Copying is blocked here. The link is tlangmi.co') }
  }
  const apps: [string, string][] = [
    ['WhatsApp', `https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${SHARE_URL}`)}`],
    ['Telegram', `https://t.me/share/url?url=${encodeURIComponent(SHARE_URL)}&text=${encodeURIComponent(SHARE_TEXT)}`],
    ['X', `https://x.com/intent/post?text=${encodeURIComponent(SHARE_TEXT)}&url=${encodeURIComponent(SHARE_URL)}`],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(SHARE_URL)}`],
  ]
  return (
    <>
      <p>Winter Fest is better with friends. Send them the link.</p>
      {reward}
      {'share' in navigator && <button className="btn primary" onClick={() => void share()}>Share to an app</button>}
      <div className="share-apps">{apps.map(([name, url]) => <a key={name} className="btn" href={url} target="_blank" rel="noopener" onClick={claim}>{name}</a>)}</div>
      <button className="btn" onClick={() => void copy()}>Copy the link</button>
    </>
  )
}

/** The same numbers as the board in the world, close up. */
export function Stats() {
  const st = useBiz((s) => s.stats)
  if (!st) return <p>Counting…</p>
  const most = st.wishColors[0]?.[1] ?? 1
  const tiles: [string, number][] = [['Here now', st.online], ['Most today', st.peak], ['Came today', st.today], ['Have come so far', st.visitors], ['With an ID', st.accounts], ['Live stalls', st.stalls], ['Snaps today', st.snapsToday], ['Super chats today', st.supersToday]]
  return (
    <>
      <dl className="stat-tiles">{tiles.map(([k, v]) => <div key={k}><dd>{v.toLocaleString('en-IN')}</dd><dt>{k}</dt></div>)}</dl>
      <h3 className="desk-h">Wishing tree</h3>
      <p>{st.wishes.toLocaleString('en-IN')} wishes hang on the tree, {st.wishesToday.toLocaleString('en-IN')} of them from today.</p>
      {st.wishColors.length > 0 && <ul className="wish-colors" aria-label="Favourite wish colors">{st.wishColors.map(([c, n]) => <li key={c}><i style={{ background: c, width: `${Math.max(6, (n / most) * 100)}%` }} /><span>{n}</span></li>)}</ul>}
      {st.lastWish && <p className="hint">Newest wish: “{st.lastWish}”</p>}
    </>
  )
}

/** A QR code, with the white border scanners need. */
export function Qr({ link, label }: { link: string; label: string }) {
  const qr = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(link)
    q.make()
    const n = q.getModuleCount()
    let path = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
    return { n, path }
  }, [link])
  return <svg viewBox={`-4 -4 ${qr.n + 8} ${qr.n + 8}`} role="img" aria-label={label} shapeRendering="crispEdges"><rect x="-4" y="-4" width={qr.n + 8} height={qr.n + 8} fill="#fff" /><path d={qr.path} fill="#0c211c" /></svg>
}

/** Charity: a UPI QR straight to the cause. The game never touches the money; admins type in the totals. */
export function Donate() {
  const d = useBiz((s) => s.donation)
  const touch = useStore((s) => s.touch)
  const link = donateLink(d)
  const pct = Math.min(100, Math.round((d.raised / Math.max(1, d.goal)) * 100))
  return (
    <>
      <h3 className="desk-h">{d.cause}</h3>
      {d.about && <p>{d.about}</p>}
      <div className="raised"><div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Raised so far"><i style={{ width: `${pct}%` }} /></div>
        <p><b>₹{d.raised.toLocaleString('en-IN')}</b> of ₹{d.goal.toLocaleString('en-IN')} from {d.donors.toLocaleString('en-IN')} {d.donors === 1 ? 'donor' : 'donors'}</p></div>
      <div className="upi">
        <Qr link={link} label="UPI QR code for donations" />
        <dl><dt>UPI ID</dt><dd><span className="wallet">{d.upi}</span><button className="btn" onClick={() => { void navigator.clipboard?.writeText(d.upi); toast('UPI ID copied') }}>Copy</button></dd><dt>Name</dt><dd>{d.payee}</dd></dl>
      </div>
      {touch && <a className="btn primary" href={link}>Open UPI app</a>}
      <Gave />
    </>
  )
}

const GIFT_STATUS = { waiting: 'Being checked', done: 'Thank you! Coins added', refused: 'Not found in the bank. Ask us if this is wrong' } as const
/** After paying by UPI: tell us the amount and reference, and get coins once an admin sees it. */
function Gave() {
  const account = useStore((s) => s.account)
  const mine = useBiz((s) => s.donations)
  const [rupees, setRupees] = useState('')
  const [ref, setRef] = useState('')
  const [anon, setAnon] = useState(false)
  const n = Math.floor(Number(rupees))
  const ok = n >= DONATE_MIN && n <= DONATE_MAX && ref.replace(/[^A-Za-z0-9]/g, '').length >= 6
  if (!account) return <p className="hint">Give any amount. Create an ID first if you want coins back: an admin checks each gift, then you get coins at the top-up rate and the fest hears about it.</p>
  return (
    <>
      <form className="gave" onSubmit={(e) => { e.preventDefault(); if (!ok) return; sendBiz({ do: 'donate', rupees: n, ref, anon }); setRupees(''); setRef('') }}>
        <h4>Gave already? Tell us</h4>
        <p className="hint">Once an admin finds it in the bank, you get {n >= DONATE_MIN ? `${donationCoins(n).toLocaleString('en-IN')} coins` : 'coins at the top-up rate'} and everyone hears about your gift{anon ? ', without your name' : ''}.</p>
        <label className="field num"><span>Amount in ₹</span><input inputMode="numeric" min={DONATE_MIN} max={DONATE_MAX} type="number" value={rupees} onChange={(e) => setRupees(e.target.value)} required /></label>
        <label className="field"><span>UPI reference (UTR)</span><input value={ref} maxLength={40} placeholder="12 digits from your payment app" onChange={(e) => setRef(e.target.value)} required /></label>
        <label className="toggle"><span><b>Give anonymously</b><small>The fest hears that someone gave, without your name. The organisers still see it, to send your coins.</small></span><input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} /></label>
        <button className="btn primary" disabled={!ok}>Send for checking</button>
      </form>
      {mine.length > 0 && <ul className="gifts">{mine.map((g) => <li key={g.id}><b>₹{g.rupees.toLocaleString('en-IN')}</b> {GIFT_STATUS[g.status]}{g.anon ? ', anonymous' : ''}</li>)}</ul>}
    </>
  )
}

/** Picks a picture for a super chat and shrinks it to a small square, which is all the drones can draw. */
export function SuperPicture({ img, setImg, optional = false }: { img: string | null; setImg: (s: string | null) => void; optional?: boolean }) {
  const [err, setErr] = useState('')
  const pick = async (f: File | undefined) => {
    setErr('')
    if (!f) return setImg(null)
    try {
      const b = await createImageBitmap(f)
      const side = Math.min(b.width, b.height)
      const c = document.createElement('canvas')
      c.width = c.height = SUPER_IMG_PX
      const g = c.getContext('2d')!
      g.fillStyle = '#000'
      g.fillRect(0, 0, SUPER_IMG_PX, SUPER_IMG_PX)
      g.drawImage(b, (b.width - side) / 2, (b.height - side) / 2, side, side, 0, 0, SUPER_IMG_PX, SUPER_IMG_PX)
      b.close()
      if (!(await checkImage(c))) return
      let out = ''
      for (let q = 0.85; q > 0.3; q -= 0.1) if ((out = c.toDataURL('image/jpeg', q)).length <= SUPER_IMG_MAX) break
      if (out.length > SUPER_IMG_MAX) throw new Error()
      setImg(out)
    } catch { setErr('That picture could not be read. Try a JPG or PNG.') }
  }
  return (
    <>
      <label className="field pic super-pic"><span>{optional ? 'Picture (optional)' : 'Picture'}</span>
        <div>{img ? <img src={img} alt="Your picture" /> : <b aria-hidden="true">+</b>}<input type="file" accept="image/*" onChange={(e) => void pick(e.target.files?.[0])} /></div>
        <small>{err || (optional ? 'Leave it empty to send just your words. ' : '') + 'The middle square is used. Bold, bright pictures on a dark background look best in lights.'}</small>
      </label>
      {optional && img && <button type="button" className="btn ghost" onClick={() => setImg(null)}>Remove the picture</button>}
    </>
  )
}

type Offer = (x: number, z: number, reach: number, key: string, label: string, run: () => void, y?: number) => void
const open = (modal: Modal) => () => set({ modal })
const OFFER_TEXT: Record<SocialKind, string> = { discord: 'Join our Discord', share: 'Share Winter Fest', instagram: 'Follow tlangmi on Instagram' }
const SPOTS = [...SOCIAL_SPOTS, STATS_KIOSK, DONATION_BOOTH, TREE_STATS, API]
/** What can be opened by walking up: the three banners, the stats stand by the gate and the charity booth. */
export function bizOffers(offer: Offer, x: number, z: number) {
  if (!SPOTS.some((p) => Math.abs(x - p.x) < 9 && Math.abs(z - p.z) < 9)) return
  for (const s of SOCIAL_SPOTS) {
    const f = before(s, 1.6)
    offer(f.x, f.z, 2.6, `social-${s.id}`, `${OFFER_TEXT[s.id]}, ${SOCIAL_REWARD} coins`, open({ k: 'social', kind: s.id }))
  }
  // The board up on the gate is only to look at; this small stand beside it opens the numbers
  const b = before(STATS_KIOSK, 1)
  offer(b.x, b.z, 1.6, 'stats', 'See the fest in numbers', open({ k: 'stats' }))
  const a = before(API, 1.6)
  offer(a.x, a.z, 2.8, 'api', "Api's ice cream", open({ k: 'api' }), 2.7)
  const d = before(DONATION_BOOTH, 1.6)
  offer(d.x, d.z, 2.6, 'donate', 'Support tlangmi.co', open({ k: 'donate' }))
}
