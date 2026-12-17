/**
 * Coins are closed-loop on purpose: they only buy effects inside Winter Fest, cannot be sent to
 * other players, won in the arcade or cashed out. Razorpay's terms rule out credits that can be
 * monetized, resold or leave the virtual world, so keep it that way.
 */
export const COIN_PAISE = 69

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

/** off: no keys yet. demo: free coins, only under `npm run dev`. test: Razorpay test keys. */
export type ShopMode = 'off' | 'demo' | 'test' | 'live'
