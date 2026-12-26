/**
 * Coins are closed-loop on purpose: they only buy things inside Winter Fest and cannot be sent to
 * other players or cashed out. Some are given away, see REWARDS, but nobody pays to play for them. Razorpay's terms rule out credits that can be
 * monetized, resold or leave the virtual world, so keep it that way.
 */
export const COIN_PAISE = 10

/** Multiples of 100 coins keep every price in whole rupees. */
export const COIN_PACKS = [
  { id: 'c100', coins: 100 },
  { id: 'c300', coins: 300 },
  { id: 'c500', coins: 500 },
  { id: 'c1000', coins: 1000 },
  { id: 'c2000', coins: 2000 },
  { id: 'c5000', coins: 5000 },
  { id: 'c10000', coins: 10000 },
] as const
export type PackId = (typeof COIN_PACKS)[number]['id']

export const paiseFor = (coins: number) => coins * COIN_PAISE
export const rupees = (paise: number) => `₹${paise % 100 ? (paise / 100).toFixed(2) : paise / 100}`

/** Free coins. Daily ones turn over at midnight in India. */
export const REWARDS = { join: 200, signup: 100, daily: 100, record: 100 } as const
/**
 * The hourly Block Blast challenge: the best score each hour, by the clock in India, wins coins. The
 * board starts empty every hour, and the winners of past hours stay on a list.
 */
export const BLAST = {
  game: 'blocks', prize: 500, keep: 24,
  /** Which hour a time falls in, counted in whole India hours. */
  hourOf: (now: number) => Math.floor((now + 5.5 * 3_600_000) / 3_600_000),
  /** When hour `h` ends. */
  endOf: (h: number) => (h + 1) * 3_600_000 - 5.5 * 3_600_000,
} as const
/** A free spin of the wheel at the rewards corner, this often. */
export const SPIN_MS = 4 * 60 * 60 * 1000
/**
 * What the wheel can land on, by weight. Mostly small coins and carnival prizes; now and then a piece
 * of clothing or a pet, and very rarely a big pile of coins. The rare ones are drawn in gold.
 */
export const SPIN_PRIZES = [
  { kind: 'coins', coins: 10, weight: 25, label: '10 coins', color: '#ffd166' },
  { kind: 'item', weight: 18, label: 'A prize', color: '#ff5d8f' },
  { kind: 'coins', coins: 25, weight: 18, label: '25 coins', color: '#5fd3ff' },
  { kind: 'piece', weight: 6, label: 'Outfit piece', color: '#c77dff', rare: true },
  { kind: 'coins', coins: 5, weight: 12, label: '5 coins', color: '#8a7bff' },
  { kind: 'coins', coins: 500, weight: 1, label: '500 coins', color: '#f2bf2f', rare: true },
  { kind: 'coins', coins: 50, weight: 9, label: '50 coins', color: '#5ff0b0' },
  { kind: 'pet', weight: 3, label: 'A pet', color: '#ff8f3d', rare: true },
  { kind: 'coins', coins: 100, weight: 4, label: '100 coins', color: '#7ee0ff' },
  { kind: 'rarePet', weight: 1.2, label: 'Rare pet', color: '#ff6bd0', rare: true },
  { kind: 'coins', coins: 1000, weight: 0.3, label: 'Jackpot 1000', color: '#ffb800', rare: true },
] as const
export type SpinPrize = (typeof SPIN_PRIZES)[number]
export const indiaDay = (now: number) => Math.floor((now + 5.5 * 3_600_000) / 86_400_000)
/** When that day begins, in ms. */
export const indiaDayStart = (day: number) => day * 86_400_000 - 5.5 * 3_600_000

/** A card and coins from the tlangmi.co team, once for each player who comes by on the day (Rin, 2026-12-24). */
export type FestiveId = 'christmas' | 'newYear'
export const FESTIVE_COINS = 500
/** A card that came up late in the evening can still be opened this long after midnight. */
export const FESTIVE_LATE_MS = 6 * 3_600_000
/** Which card a moment calls for, by the date in India. `year` is the year the card is for. */
export function festiveOn(now: number): { id: FestiveId; year: number } | null {
  const d = new Date(now + 5.5 * 3_600_000)
  const day = `${d.getUTCMonth() + 1}-${d.getUTCDate()}`
  const id = day === '12-25' ? 'christmas' : day === '1-1' ? 'newYear' : null
  return id && { id, year: d.getUTCFullYear() }
}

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
