import { COIN_PACKS, COIN_PAISE, type PackId, type TopUp, paiseFor, rupees, upiLink } from '@winter-fest/shared'
import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useState } from 'react'
import { buy, loadCheckout } from '../lib/shop.ts'
import { send } from '../lib/net.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

const LINKS = [['about', 'About'], ['pricing', 'Pricing'], ['contact', 'Contact'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['refunds', 'Refunds'], ['delivery', 'Delivery']] as const
/** Opens in a new tab, so nobody drops out of the fest to read them. */
export const PolicyLinks = ({ only }: { only?: readonly string[] }) => (
  <nav className="links" aria-label="About and policies">
    {LINKS.filter(([k]) => !only || only.includes(k)).map(([k, label]) => <a key={k} href={`/${k}`} target="_blank" rel="noopener">{label}</a>)}
  </nav>
)


const copy = (text: string, what: string) => void navigator.clipboard?.writeText(text).then(() => toast(`${what} copied`), () => {})

export function Coins() {
  const coins = useStore((s) => s.coins)
  const wallet = useStore((s) => s.wallet)
  const shop = useStore((s) => s.shop)
  const account = useStore((s) => s.account)
  const buying = useStore((s) => s.buying)
  const receipt = useStore((s) => s.receipt)
  const topups = useStore((s) => s.topups)
  const [pack, setPack] = useState<PackId>('c100')
  const [paying, setPaying] = useState<string | null>(null)
  useEffect(() => {
    if (shop === 'live' || shop === 'test') loadCheckout().catch(() => {})
    return () => set({ receipt: null })
  }, [shop])
  const price = rupees(paiseFor(COIN_PACKS.find((p) => p.id === pack)!.coins))
  const open = topups.find((t) => t.id === paying && t.status === 'waiting')
  // Real money only goes into a wallet that cannot get lost with a cookie
  const guest = !account && shop !== 'demo'
  const go = () => {
    if (guest) return set({ modal: { k: 'account', why: 'Create an ID before you top up, so your coins and items are safe. It comes with 100 free coins.' } })
    if (shop !== 'upi') return buy(pack)
    // One of this size is already waiting: show its code again, so one payment never gets two
    const same = topups.find((t) => t.status === 'waiting' && t.coins === COIN_PACKS.find((p) => p.id === pack)!.coins)
    if (same) return setPaying(same.id)
    const had = new Set(topups.map((t) => t.id))
    send({ t: 'topup', pack })
    // The new one opens as soon as it is there
    const stop = useStore.subscribe((s) => { const t = s.topups.find((x) => !had.has(x.id)); if (t) { stop(); setPaying(t.id) } })
    setTimeout(stop, 8000)
  }
  if (open) return <PayUpi t={open} back={() => setPaying(null)} />
  return (
    <>
      <p className="balance"><Icon n="coin" size={30} /><b>{coins.toLocaleString('en-IN')}</b> coins</p>
      {receipt && <p className="note" role="status">{receipt.coins} coins added.{receipt.payment && <> Payment ID <span className="wallet">{receipt.payment}</span></>}</p>}
      {shop === 'demo' && <p className="note warn">Local demo: coins are free here.</p>}
      {shop === 'test' && <p className="note warn">Test mode: no real money is taken.</p>}
      <div className="packs">
        {COIN_PACKS.map((p) => <button key={p.id} aria-pressed={p.id === pack} onClick={() => setPack(p.id)}><b><Icon n="coin" size={20} />{p.coins}</b><span>{rupees(paiseFor(p.coins))}</span></button>)}
      </div>
      <button className="btn primary" disabled={shop === 'off' || buying !== null} onClick={go}>
        {shop === 'off' ? 'Coins go on sale soon' : guest ? 'Create ID to top up' : buying === 'confirming' ? 'Confirming payment…' : buying ? 'Opening payment…' : shop === 'demo' ? 'Add free demo coins' : shop === 'upi' ? `Pay ${price} by UPI` : `Pay ${price}`}
      </button>
      {shop === 'upi' && (
        <ol className="steps">
          <li>Pick a pack and pay by UPI: scan the QR or use the UPI ID.</li>
          <li>Send the payment screenshot to us on WhatsApp.</li>
          <li>We check it and add the coins to your wallet.</li>
        </ol>
      )}
      {topups.length > 0 && (
        <ul className="topups">{topups.map((t) => (
          <li key={t.id}><span><b>{t.coins} coins</b><small className="wallet">{t.id}, {new Date(t.ts).toLocaleDateString([], { day: 'numeric', month: 'short' })}</small></span>
            {t.status === 'waiting' ? <button className="btn" onClick={() => setPaying(t.id)}>Pay or send proof</button> : <i className={t.status}>{t.status === 'done' ? 'Added' : 'Not approved'}</i>}</li>
        ))}</ul>
      )}
      <p className="hint">1 coin is {rupees(COIN_PAISE)}. Coins only work inside Winter Fest. They cannot be cashed out or given to other players. You must be 18, or have a parent buy them for you.</p>
      {wallet && <p className="hint">Wallet ID for support: <span className="wallet">{wallet}</span></p>}
      <PolicyLinks only={['terms', 'refunds', 'privacy', 'contact']} />
    </>
  )
}

/** Everything needed to pay one top-up by UPI and to send the proof. */
function PayUpi({ t, back }: { t: TopUp; back: () => void }) {
  const to = useStore((s) => s.payTo)
  const touch = useStore((s) => s.touch)
  const link = to ? upiLink(to, t) : ''
  const qr = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(link)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { n, d }
  }, [link])
  if (!to) return <p>Top-ups are closed right now.</p>
  const say = `Hi, I paid ${rupees(t.paise)} for ${t.coins} Winter Fest coins. Top-up code: ${t.id}. Email: ${get().account?.email ?? ''}. My payment screenshot is attached.`
  return (
    <>
      <p className="balance"><b>{rupees(t.paise)}</b> for {t.coins} coins</p>
      <div className="upi">
        <svg viewBox={`-3 -3 ${qr.n + 6} ${qr.n + 6}`} role="img" aria-label="UPI QR code" shapeRendering="crispEdges"><rect x="-3" y="-3" width={qr.n + 6} height={qr.n + 6} fill="#fff" /><path d={qr.d} fill="#0c211c" /></svg>
        <dl>
          <dt>UPI ID</dt><dd><span className="wallet">{to.id}</span><button className="btn" onClick={() => copy(to.id, 'UPI ID')}>Copy</button></dd>
          <dt>Name</dt><dd>{to.payee}</dd>
          <dt>Top-up code</dt><dd><span className="wallet">{t.id}</span><button className="btn" onClick={() => copy(t.id, 'Code')}>Copy</button></dd>
        </dl>
      </div>
      <ol className="steps">
        <li>{touch ? 'Open your UPI app, or scan the QR from another phone.' : 'Scan the QR with any UPI app.'} Check that the name is {to.payee}.</li>
        <li>Pay exactly {rupees(t.paise)} and take a screenshot.</li>
        <li>Send it to {to.phone} on WhatsApp, with the code {t.id}.</li>
      </ol>
      {touch && <a className="btn" href={link}>Open UPI app</a>}
      <a className="btn primary" href={`https://wa.me/91${to.phone}?text=${encodeURIComponent(say)}`} target="_blank" rel="noopener">Send screenshot on WhatsApp</a>
      <p className="hint">The coins arrive once we have seen the payment. You can close this and come back any time.</p>
      <button className="btn" onClick={back}>Back</button>
    </>
  )
}
