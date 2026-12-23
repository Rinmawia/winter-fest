/**
 * The Supabase project that holds business accounts. Both values are public by design (the
 * browser needs them), and row level security protects the data. Find them in Supabase under
 * Project Settings, API Keys. Never put a secret or service_role key here.
 */
export const SUPABASE = { url: 'https://pxfajbngketspvacskeu.supabase.co', key: 'sb_publishable_6QULs339qK-lf_kHP7XvVw_f7h07E1V' }

export interface Product { id: string; name: string; about: string; paise: number | null; img: string | null }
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
  /** Put there from the admin page to try things out. */
  test?: boolean
}

export const BOT_MODES = ['wander', 'gather', 'still', 'fight'] as const
export type BotMode = (typeof BOT_MODES)[number]
export const MAX_BOTS = 300
