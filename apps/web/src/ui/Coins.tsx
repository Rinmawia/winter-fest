import { COIN_PACKS, COIN_PAISE, type PackId, paiseFor, rupees } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { buy, loadCheckout } from '../lib/shop.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

const LINKS = [['about', 'About'], ['pricing', 'Pricing'], ['contact', 'Contact'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['refunds', 'Refunds'], ['delivery', 'Delivery']] as const
/** Opens in a new tab, so nobody drops out of the fest to read them. */
export const PolicyLinks = ({ only }: { only?: readonly string[] }) => (
  <nav className="links" aria-label="About and policies">
    {LINKS.filter(([k]) => !only || only.includes(k)).map(([k, label]) => <a key={k} href={`/${k}`} target="_blank" rel="noopener">{label}</a>)}
  </nav>
)

export function Coins() {
  const coins = useStore((s) => s.coins)
  const wallet = useStore((s) => s.wallet)
  const shop = useStore((s) => s.shop)
  const buying = useStore((s) => s.buying)
  const receipt = useStore((s) => s.receipt)
  const [pack, setPack] = useState<PackId>('c100')
  useEffect(() => {
    if (shop === 'live' || shop === 'test') loadCheckout().catch(() => {})
    return () => set({ receipt: null })
  }, [shop])
  const price = rupees(paiseFor(COIN_PACKS.find((p) => p.id === pack)!.coins))
  return (
    <>
      <p className="balance"><Icon n="coin" size={30} /><b>{coins.toLocaleString('en-IN')}</b> coins</p>
      {receipt && <p className="note" role="status">{receipt.coins} coins added.{receipt.payment && <> Payment ID <span className="wallet">{receipt.payment}</span></>}</p>}
      {shop === 'demo' && <p className="note warn">Local demo: coins are free here.</p>}
      {shop === 'test' && <p className="note warn">Test mode: no real money is taken.</p>}
      <p>Spend coins on super chats the drones write across the sky. 1 coin is {rupees(COIN_PAISE)}.</p>
      <div className="packs">
        {COIN_PACKS.map((p) => <button key={p.id} aria-pressed={p.id === pack} onClick={() => setPack(p.id)}><b><Icon n="coin" size={20} />{p.coins}</b><span>{rupees(paiseFor(p.coins))}</span></button>)}
      </div>
      <button className="btn primary" disabled={shop === 'off' || buying !== null} onClick={() => buy(pack)}>
        {shop === 'off' ? 'Coins go on sale soon' : buying === 'confirming' ? 'Confirming payment…' : buying ? 'Opening payment…' : shop === 'demo' ? 'Add free demo coins' : `Pay ${price}`}
      </button>
      <p className="hint">Coins only work inside Winter Fest. They cannot be cashed out or given to other players. They stay with this browser, so clearing its cookies loses them. You must be 18, or have a parent buy them for you.</p>
      <p className="hint">Wallet ID for support: <span className="wallet">{wallet}</span></p>
      <PolicyLinks only={['terms', 'refunds', 'privacy', 'contact']} />
    </>
  )
}
