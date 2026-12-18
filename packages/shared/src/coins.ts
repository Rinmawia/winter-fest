/**
 * Coins are closed-loop on purpose: they only buy things inside Winter Fest and cannot be sent to
 * other players or cashed out. Some are given away, see REWARDS, but nobody pays to play for them. Razorpay's terms rule out credits that can be
 * monetized, resold or leave the virtual world, so keep it that way.
 */
export const COIN_PAISE = 49

/** Multiples of 100 coins keep every price in whole rupees. */
export const COIN_PACKS = [
  { id: 'c100', coins: 100 },
  { id: 'c300', coins: 300 },
  { id: 'c500', coins: 500 },
  { id: 'c1000', coins: 1000 },
] as const
export type PackId = (typeof COIN_PACKS)[number]['id']

export const paiseFor = (coins: number) => coins * COIN_PAISE
export const rupees = (paise: number) => `₹${paise % 100 ? (paise / 100).toFixed(2) : paise / 100}`

/** Free coins, for players with an account. Daily ones turn over at midnight in India. */
export const REWARDS = { signup: 100, daily: 100, record: 100 } as const
/** A free spin of the wheel at the rewards corner, this often. */
export const SPIN_MS = 4 * 60 * 60 * 1000
/** What the wheel can land on, by weight. Coins, a carnival prize, or now and then a prize pet. */
export const SPIN_PRIZES = [
  { kind: 'coins', coins: 10, weight: 30, label: '10 coins', color: '#ffd166' },
  { kind: 'item', weight: 20, label: 'A prize', color: '#ff5d8f' },
  { kind: 'coins', coins: 25, weight: 20, label: '25 coins', color: '#5fd3ff' },
  { kind: 'coins', coins: 5, weight: 14, label: '5 coins', color: '#8a7bff' },
  { kind: 'coins', coins: 50, weight: 9, label: '50 coins', color: '#5ff0b0' },
  { kind: 'pet', weight: 4, label: 'A pet', color: '#ff8f3d' },
  { kind: 'coins', coins: 100, weight: 3, label: '100 coins', color: '#f2bf2f' },
] as const
export type SpinPrize = (typeof SPIN_PRIZES)[number]
export const indiaDay = (now: number) => Math.floor((now + 5.5 * 3_600_000) / 86_400_000)

/**
 * Where players send money until Razorpay is on: pay by UPI, then send the screenshot. An admin
 * checks it and the coins arrive. Top-ups open once `id` is filled in. Anyone who tops up sees these.
 */
export const UPI = { id: '8259944141@kotakbank', payee: 'K LALRINMAWIA', phone: '8259944141' }
export interface TopUp { id: string; coins: number; paise: number; ts: number; status: 'waiting' | 'done' | 'refused' }
export const upiLink = (to: { id: string; payee: string }, t: Pick<TopUp, 'id' | 'paise'>) =>
  `upi://pay?${[['pa', to.id], ['pn', to.payee], ['am', (t.paise / 100).toFixed(2)], ['cu', 'INR'], ['tn', `Winter Fest ${t.id}`]].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`

/** off: no keys yet. upi: by hand, see UPI. demo: free coins, only under `npm run dev`. test: Razorpay test keys. */
export type ShopMode = 'off' | 'upi' | 'demo' | 'test' | 'live'
