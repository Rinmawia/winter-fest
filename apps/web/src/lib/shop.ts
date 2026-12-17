import type { PackId, ServerMsg } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { send } from './net.ts'
import { get, set, toast } from './store.ts'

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
    key: o.key, order_id: o.order, amount: o.paise, currency: 'INR', name: 'Winter Fest', description: `${o.coins} coins`, theme: { color: '#12263a' },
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
  if (!m.added) return
  set({ buying: null, receipt: { coins: m.added, payment: m.payment } })
  blip('good')
  if (get().modal?.k !== 'coins') toast(`${m.added} coins added`)
}
