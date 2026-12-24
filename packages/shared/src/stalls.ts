/**
 * The Supabase project that holds business accounts. Both values are public by design (the
 * browser needs them), and row level security protects the data. Find them in Supabase under
 * Project Settings, API Keys. Never put a secret or service_role key here.
 */
export const SUPABASE = { url: 'https://pxfajbngketspvacskeu.supabase.co', key: 'sb_publishable_6QULs339qK-lf_kHP7XvVw_f7h07E1V' }

/** A product's button: open a link, or call or WhatsApp a number. `to` is the URL or the phone number. */
export type CtaKind = 'link' | 'call' | 'whatsapp'
export const CTA_KINDS: CtaKind[] = ['link', 'call', 'whatsapp']
export const CTA_LABEL: Record<CtaKind, string> = { link: 'Order now', call: 'Call to order', whatsapp: 'WhatsApp us' }
export interface Cta { kind: CtaKind; label: string; to: string }
/** A button worth showing, or null: links must be https, numbers 6 to 15 digits. */
export function ctaOf(kind: unknown, label: unknown, to: unknown): Cta | null {
  if (typeof kind !== 'string' || !(CTA_KINDS as string[]).includes(kind) || typeof to !== 'string') return null
  const k = kind as CtaKind
  const t = to.trim()
  if (k === 'link' && !/^https:\/\/[^\s]{4,290}$/i.test(t)) return null
  if (k !== 'link' && !/^\+?[\d\s-]{6,20}$/.test(t)) return null
  const l = typeof label === 'string' && label.trim() ? label.trim().slice(0, 24) : CTA_LABEL[k]
  return { kind: k, label: l, to: k === 'link' ? t : t.replace(/[^\d+]/g, '') }
}
/** Where the button goes. */
export const ctaHref = (c: Cta) => (c.kind === 'link' ? c.to : c.kind === 'call' ? `tel:${c.to}` : `https://wa.me/${c.to.replace(/\D/g, '')}`)
export interface Product { id: string; name: string; about: string; paise: number | null; img: string | null; cta?: Cta | null }
/** What a market stall or a Ramhlun North store shows. `n` is the index in PLOTS, see plotName. */
export interface StallInfo {
  n: number
  name: string
  tagline: string
  about: string
  color: string
  logo: string | null
  phone: string
  email: string
  website: string
  instagram: string
  products: Product[]
  /** An id from CATEGORIES, which sets the goods on show. */
  category?: string
  /** Put there from the admin page to try things out. */
  test?: boolean
}

export const BOT_MODES = ['wander', 'gather', 'still', 'fight'] as const
export type BotMode = (typeof BOT_MODES)[number]
export const MAX_BOTS = 300
