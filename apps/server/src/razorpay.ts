export interface RazorpayEnv {
  RAZORPAY_KEY_ID?: string
  RAZORPAY_KEY_SECRET?: string
  RAZORPAY_WEBHOOK_SECRET?: string
  /** Only tests point this at a stand-in. */
  RAZORPAY_API?: string
}
export interface Payment { id: string; order_id: string | null; amount: number; currency: string; status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed' }
export interface Refund { id: string; payment_id: string; amount: number }

const enc = new TextEncoder()
async function signed(secret: string, body: string, hex: string | null): Promise<boolean> {
  if (!hex || !/^[0-9a-f]{64}$/.test(hex)) return false
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16)), enc.encode(body))
}

/** The few Razorpay calls we need. Amounts are in paise. */
export class Razorpay {
  key: string
  secret: string
  api: string
  constructor(key: string, secret: string, api: string) {
    this.key = key
    this.secret = secret
    this.api = api
  }
  static from(env: RazorpayEnv): Razorpay | null {
    const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret } = env
    return key && secret ? new Razorpay(key, secret, env.RAZORPAY_API ?? 'https://api.razorpay.com') : null
  }
  static webhookOk = async (env: RazorpayEnv, raw: string, sig: string | null) =>
    !!env.RAZORPAY_WEBHOOK_SECRET && signed(env.RAZORPAY_WEBHOOK_SECRET, raw, sig)

  get mode() {
    return this.key.startsWith('rzp_live_') ? 'live' as const : 'test' as const
  }
  async call<T>(path: string, body?: object): Promise<T> {
    const r = await fetch(`${this.api}/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Basic ${btoa(`${this.key}:${this.secret}`)}`, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    if (!r.ok) throw new Error(`${path}: ${r.status} ${(await r.text()).slice(0, 300)}`)
    return r.json()
  }
  createOrder = async (amount: number, notes: Record<string, string>) => (await this.call<{ id: string }>('orders', { amount, currency: 'INR', notes })).id
  payments = async (order: string) => (await this.call<{ items: Payment[] }>(`orders/${encodeURIComponent(order)}/payments`)).items
  capture = (p: Payment) => this.call<Payment>(`payments/${p.id}/capture`, { amount: p.amount, currency: p.currency })
  /** Proof that the browser's "paid" message came out of Razorpay's checkout. */
  checkoutOk = (order: string, payment: string, sig: string) => signed(this.secret, `${order}|${payment}`, sig)
}
