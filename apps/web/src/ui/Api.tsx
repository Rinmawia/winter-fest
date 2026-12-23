import { API, FIREWORK, ITEMS, STOCK, apiLink, paiseFor } from '@winter-fest/shared'
import { blip } from '../lib/audio.ts'
import { useBiz } from '../lib/biz.ts'
import { send } from '../lib/net.ts'
import { set, toast, useStore } from '../lib/store.ts'
import { Qr } from './Biz.tsx'
import { Icon, ItemIcon } from './Icon.tsx'

/** Api by the entrance: her ice cream for coins, and her own UPI for anyone who wants to give her money directly. */
export function ApiStand() {
  const n = useStore((s) => s.stock[API.item] ?? 0)
  const coins = useStore((s) => s.coins)
  const touch = useStore((s) => s.touch)
  const sold = useBiz((s) => s.apiSold)
  const raised = useBiz((s) => s.apiRaised)
  const { price } = STOCK[API.item]
  return (
    <>
      <p>Api sits by the entrance with her buckets, scooping ice cream for everyone who comes in.</p>
      {sold ? (
        <div className="api-sold" role="status">
          <p><b>{sold.toLocaleString('en-IN')}</b> ice {sold === 1 ? 'cream' : 'creams'} sold</p>
          {raised > 0 && <p><b>₹{(paiseFor(raised) / 100).toLocaleString('en-IN')}</b> raised for Api from the game <small>{raised.toLocaleString('en-IN')} coins</small></p>}
        </div>
      ) : <p className="api-sold" role="status">No ice creams sold yet. Be the first!</p>}
      <ul className="guns">
        <li>
          <ItemIcon item={API.item} size={52} />
          <div><b>{ITEMS[API.item].name}</b><small>{ITEMS[API.item].hint}</small>{n > 0 && <small>You have {n} in your bag.</small>}</div>
          {coins < price
            ? <button className="btn" onClick={() => set({ modal: { k: 'coins' } })}>Get {price} coins</button>
            : <button className="btn primary" aria-label={`Buy for ${price} coins`} disabled={n >= FIREWORK.most} onClick={() => { send({ t: 'buyStock', item: API.item }); blip('tap') }}><Icon n="coin" size={16} />{price}</button>}
        </li>
      </ul>
      <p className="note">All ice cream purchases go directly to Api as a donation.</p>
      <h3 className="desk-h">Pay Api directly</h3>
      <div className="upi">
        <Qr link={apiLink} label="UPI QR code to pay Api" />
        <dl><dt>UPI ID</dt><dd><span className="wallet">{API.upi}</span><button className="btn" onClick={() => { void navigator.clipboard?.writeText(API.upi); toast('UPI ID copied') }}>Copy</button></dd><dt>Name</dt><dd>{API.payee}</dd></dl>
      </div>
      {touch ? <a className="btn primary" href={apiLink}>Pay Api with a UPI app</a> : <p className="hint">Scan the code with any UPI app on your phone. The money goes straight to Api.</p>}
    </>
  )
}
