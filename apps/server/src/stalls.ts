import { CLOTH_COLORS, type StallInfo, cleanAndCensor, slotText, stallOk, ctaOf, categoryOf } from '@winter-fest/shared'
import type { AccountEnv } from './accounts.ts'
import { picUrl } from './shop.ts'

interface Row {
  owner: string; id: string; stall: number; name: string; tagline: string; about: string; color: string; logo_path: string | null; phone: string; email: string; website: string; instagram: string; category: string
}
interface Goods { id: string; business: string; name: string; about: string; price_paise: number | null; image_path: string | null; cta_kind: string | null; cta_label: string; cta_url: string }
/**
 * Which account owns each booked stall, by stall index. Ads and decorations are bought by the owner
 * in the game, so the server needs to know whose stall is whose. Never sent to players.
 */
export const owners = new Map<number, string>()
/** Which business is at each booked stall, by stall index. One account can run several. */
export const bizAt = new Map<number, string>()
/** Approved businesses that have a stall, and what they have on sale: all that players ever see. Null when the database cannot be read, so the old list stays up. */
export async function loadStalls(env: AccountEnv): Promise<StallInfo[] | null> {
  const booked = `b.status = 'approved' AND b.stall IS NOT NULL`
  const got = await env.DB.batch([
    env.DB.prepare(`SELECT owner, id, stall, name, tagline, about, color, logo_path, phone, email, website, instagram, category FROM businesses b WHERE ${booked}`),
    env.DB.prepare(`SELECT p.id, p.business, p.name, p.about, p.price_paise, p.image_path, p.cta_kind, p.cta_label, p.cta_url FROM products p JOIN businesses b ON b.id = p.business WHERE ${booked} AND p.available = 1 ORDER BY p.created_at`),
  ]).catch((e) => { console.error('stalls failed to load', e); return null })
  if (!got) return null
  const rows = (got[0].results as Row[]).filter((b) => stallOk(b.stall))
  const goods = Map.groupBy(got[1].results as Goods[], (p) => p.business)
  owners.clear()
  bizAt.clear()
  for (const b of rows) {
    owners.set(b.stall - 1, b.owner)
    bizAt.set(b.stall - 1, b.id)
  }
  return rows.map((b) => ({
    n: b.stall - 1, name: cleanAndCensor(b.name, 40), tagline: cleanAndCensor(b.tagline, 60), about: cleanAndCensor(b.about, 600), color: b.color, logo: picUrl(b.logo_path),
    phone: b.phone, email: b.email, website: /^https?:\/\//i.test(b.website) ? b.website : '', instagram: b.instagram, ...(categoryOf(b.category) && { category: b.category }),
    products: (goods.get(b.id) ?? []).map((p) => ({ id: p.id, name: cleanAndCensor(p.name, 60), about: cleanAndCensor(p.about, 240), paise: p.price_paise, img: picUrl(p.image_path), cta: ctaOf(p.cta_kind, cleanAndCensor(p.cta_label, 24), p.cta_url) })),
  }))
}

const SAMPLES = [
  { name: 'Aizawl Coffee Cart', tagline: 'Hot brews for cold nights', items: ['Filter coffee', 'Hot chocolate', 'Ginger tea'] },
  { name: 'Puan & Co', tagline: 'Handwoven winter wear', items: ['Wool scarf', 'Woven shawl', 'Knit cap'] },
  { name: 'Momo Corner', tagline: 'Steamed while you wait', items: ['Pork momo', 'Veg momo', 'Chilli momo'] },
  { name: 'Hill Candles', tagline: 'Little lights, made by hand', items: ['Pine candle', 'Orange candle', 'Gift set'] },
  { name: 'Snow Records', tagline: 'Vinyl, tapes and posters', items: ['Festival poster', 'Mixtape', 'Sticker pack'] },
]
export function testStall(n: number): StallInfo {
  const s = SAMPLES[n % SAMPLES.length]
  return {
    n, name: s.name, tagline: s.tagline, about: `This is a test stall, so nothing here is really for sale. It shows how a business will look at ${slotText(n + 1)}.`, color: CLOTH_COLORS[n % 6], logo: null,
    phone: '', email: '', website: 'https://example.com', instagram: '', test: true,
    products: s.items.map((name, i) => ({ id: `test-${n}-${i}`, name, about: 'Sample product', paise: (i + 1) * 12000 + n * 500, img: null })),
  }
}
