import { type PackId, type ServerMsg, isItem, priceOf } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { send } from './net.ts'
import { onHill, orderIn } from './jobs.ts'
import { get, reveal, set, toast } from './store.ts'

interface Checkout { open(): void }
type Result = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
declare global {
  interface Window { Razorpay?: new (o: object) => Checkout }
}

/** Razorpay's script is only fetched by people who open the shop. */
let loading: Promise<void> | null = null
export const loadCheckout = () =>
  (loading ??= new Promise<void>((ok, fail) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => ok()
    s.onerror = () => { loading = null; s.remove(); fail(new Error('blocked')) }
    document.head.append(s)
  }))

export function buy(pack: PackId) {
  if (get().conn !== 'online') return toast('You are offline. Try again in a moment.')
  set({ buying: 'opening' })
  send({ t: 'buy', pack })
}
/** A toy, or a piece to wear as slot.piece. */
export function unlock(key: string) {
  if (onHill()) return toOrder([key])
  if (canPay(priceOf(key) ?? 0)) send({ t: 'unlock', item: key })
}
/** The Store is closed on the hill, so what is bought there from any app goes into an order instead. */
function toOrder(keys: string[]) {
  set({ editing: false })
  orderIn(keys[0].startsWith('pet.') ? 'pets' : keys[0].startsWith('legend.') ? 'skins' : keys[0].startsWith('att.') || isItem(keys[0]) ? 'weapons' : 'clothes', keys)
  toast('The Store is closed up here, so it is in your order now. A rider brings it.')
}
/** A new skin for somebody else. The coins are only taken when they accept. False when it could not be offered. */
export function buyGift(to: string, key: string, wrap: boolean): boolean {
  if (onHill()) { toast('The Store is closed up here. Buy the gift once you are back in the fest.'); return false }
  if (!canPay(priceOf(key) ?? 0)) return false
  send({ t: 'gift', to, key, wrap, buy: true })
  return true
}
/** Something found in the secondhand pile. The server knows its price. */
export function buyFind(key: string, price: number) {
  if (canPay(price)) send({ t: 'pileBuy', item: key })
}
/** Says how many coins are missing, and opens where to get them. */
function canPay(price: number): boolean {
  const { conn, account, coins, shop } = get()
  if (conn !== 'online') { toast('Go into the fest first, then buy it.'); return false }
  if (coins >= price) return true
  toast(`You need ${(price - coins).toLocaleString('en-IN')} more coins for that.`)
  set({ modal: account || shop === 'demo' ? { k: 'coins' } : { k: 'account', why: 'Sign up and 100 coins are yours right away.' } })
  return false
}
/** Several at once. The server takes a few purchases together, then one every two seconds. */
export function unlockAll(keys: string[]) {
  if (onHill()) return toOrder(keys)
  keys.forEach((k, i) => (i < 4 ? unlock(k) : setTimeout(() => unlock(k), (i - 3) * 2100)))
}
export function buyFailed() {
  set({ buying: null })
  toast('Payment could not start. You were not charged. Try again in a minute.')
}
export async function openCheckout(o: Extract<ServerMsg, { t: 'order' }>) {
  try {
    await loadCheckout()
  } catch {
    return buyFailed()
  }
  let done = false
  new window.Razorpay!({
    key: o.key, order_id: o.order, amount: o.paise, currency: 'INR', name: 'Winter Fest', description: `${o.coins} coins`, theme: { color: '#0f372e' },
    handler: (r: Result) => {
      done = true
      set({ buying: 'confirming' })
      // If the connection dropped while paying, the server finds the payment itself when we are back
      send({ t: 'paid', order: r.razorpay_order_id, payment: r.razorpay_payment_id, sig: r.razorpay_signature })
      setTimeout(() => {
        if (get().buying !== 'confirming') return
        set({ buying: null })
        toast('Payment received. Your coins are on their way.')
      }, 15_000)
    },
    modal: { ondismiss: () => { if (!done) set({ buying: null }) } },
  }).open()
}
export function gotCoins(m: Extract<ServerMsg, { t: 'coins' }>) {
  set({ coins: m.coins })
  // What a trip paid is on the card that says it is over, and a tip or a gift on a plate comes with its own news
  if (!m.added || m.why === 'fare' || m.why === 'late' || m.why === 'tipPay' || m.why === 'thleng' || m.why === 'cheerPay' || m.why === 'fish') return
  if (m.why === 'festive') {
    set({ festive: null })
    return reveal({ kind: 'gift', coins: m.added, title: `${m.added} coins`, sub: 'From the tlangmi.co team', rare: true })
  }
  const said = m.why === 'join' ? 'Welcome to Winter Fest' : m.why === 'daily' ? 'Daily coins claimed' : m.why === 'signup' ? 'Welcome! Your sign-up bonus is here' : m.why === 'record' ? 'New high score' : m.why === 'blast' ? 'You won the Block Blast hourly challenge' : m.why === 'refund' ? 'Your ticket came back' : m.why === 'admin' ? 'A gift from the organisers' : m.why === 'jobBack' ? 'Your coins are back' : ''
  if (said) {
    blip('good')
    return toast(`${said}: ${m.added} coins`)
  }
  set({ buying: null, receipt: { coins: m.added, payment: m.payment } })
  blip('good')
  if (get().modal?.k !== 'coins') toast(`${m.added} coins added`)
}
