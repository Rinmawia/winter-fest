import { CLOTH_COLORS, SUPABASE, type StallInfo, cleanAndCensor, slotText, stallOk, ctaOf, categoryOf } from '@winter-fest/shared'

export interface SupabaseEnv { SUPABASE_URL?: string; SUPABASE_KEY?: string }
/** The project in packages/shared/src/stalls.ts, unless the worker is started with another one. */
export function supabase(env: SupabaseEnv): { url: string; key: string } | null {
  const url = (env.SUPABASE_URL || SUPABASE.url).replace(/\/+$/, '')
  const key = env.SUPABASE_KEY || SUPABASE.key
  return url && key ? { url, key } : null
}

/** Is this the access token of a signed-in admin? Supabase checks the token and our admins table. */
export async function isAdmin(env: SupabaseEnv, token: string): Promise<boolean> {
  const sb = supabase(env)
  if (!sb) return false
  const r = await fetch(`${sb.url}/rest/v1/rpc/is_admin`, { method: 'POST', headers: { apikey: sb.key, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => null)
  return r?.ok === true && (await r.json().catch(() => false)) === true
}

interface Row {
  owner?: string; id: string; stall: number; name: string; tagline: string; about: string; color: string; logo_path: string | null; phone: string; email: string; website: string; instagram: string; category?: string
  products: { id: string; name: string; about: string; price_paise: number | null; image_path: string | null; created_at: string; cta_kind?: string | null; cta_label?: string; cta_url?: string }[]
}
const COLUMNS = 'id,stall,name,tagline,about,color,logo_path,phone,email,website,instagram,products(id,name,about,price_paise,image_path,created_at)'
/** Product buttons need the 20261223190000 migration; without it they are left out, and tried again now and then. */
/** Also the business category (20261224100000). */
const CTA_COLUMNS = COLUMNS.replace('instagram,', 'instagram,category,').replace('created_at)', 'created_at,cta_kind,cta_label,cta_url)')
let ctaOffUntil = 0
/**
 * Which account owns each booked stall, by stall index. Ads and decorations are bought by the owner
 * in the game, so the server needs to know whose stall is whose. Never sent to players.
 */
export const owners = new Map<number, string>()
/** Which business is at each booked stall, by stall index. One account can run several. */
export const bizAt = new Map<number, string>()
/** Reading `owner` needs the 20261218120000 migration. Until it has run, stalls load without it, and it is tried again now and then. */
let ownerOffUntil = 0
/** Approved businesses that have a stall. Null when Supabase cannot be reached, so the old list stays up. */
export async function loadStalls(env: SupabaseEnv): Promise<StallInfo[] | null> {
  const sb = supabase(env)
  if (!sb) return []
  let withOwner = Date.now() > ownerOffUntil
  let withCta = Date.now() > ctaOffUntil
  const get = () => fetch(`${sb.url}/rest/v1/businesses?select=${withOwner ? 'owner,' : ''}${withCta ? CTA_COLUMNS : COLUMNS}&status=eq.approved&stall=not.is.null`, { headers: { apikey: sb.key } }).catch(() => null)
  let r = await get()
  if (r && r.status === 400 && withCta) {
    withCta = false
    ctaOffUntil = Date.now() + 10 * 60_000
    r = await get()
  }
  if (r && (r.status === 400 || r.status === 401 || r.status === 403) && withOwner) {
    withOwner = false
    ownerOffUntil = Date.now() + 10 * 60_000
    r = await get()
  }
  if (!r?.ok) {
    console.error('stalls failed to load', r?.status)
    return null
  }
  const img = (path: string | null) => (path ? `${sb.url}/storage/v1/object/public/business/${path}` : null)
  const rows = ((await r.json()) as Row[]).filter((b) => stallOk(b.stall))
  owners.clear()
  bizAt.clear()
  for (const b of rows) {
    if (b.owner) owners.set(b.stall - 1, b.owner)
    bizAt.set(b.stall - 1, b.id)
  }
  return rows.map((b) => ({
    n: b.stall - 1, name: cleanAndCensor(b.name, 40), tagline: cleanAndCensor(b.tagline, 60), about: cleanAndCensor(b.about, 600), color: b.color, logo: img(b.logo_path),
    phone: b.phone, email: b.email, website: /^https?:\/\//i.test(b.website) ? b.website : '', instagram: b.instagram, ...(categoryOf(b.category) && { category: b.category }),
    products: b.products.sort((x, y) => (x.created_at < y.created_at ? -1 : 1)).map((p) => ({ id: p.id, name: cleanAndCensor(p.name, 60), about: cleanAndCensor(p.about, 240), paise: p.price_paise, img: img(p.image_path), cta: ctaOf(p.cta_kind, cleanAndCensor(p.cta_label ?? '', 24), p.cta_url) })),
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
