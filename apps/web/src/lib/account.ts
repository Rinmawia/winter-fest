import { STARTER_ITEMS } from '@winter-fest/shared'
import { dropToken, saveLocal } from './cookies.ts'
import { reconnect } from './net.ts'
import { get, set } from './store.ts'

/**
 * Accounts are Supabase logins. Its client is large, so it is only fetched by people who are signed
 * in, who come from an email link, or who open the sign-up form.
 */
let loading: Promise<typeof import('../portal/sb.ts')> | null = null
export const supabase = () => (loading ??= import('../portal/sb.ts').then((m) => { watch(m); return m }))
const stored = () => {
  try {
    return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k))
  } catch {
    return false
  }
}
const arrived = /access_token=|error_description=/.test(location.hash)

/** Keeps the fest in step with the login, wherever on the page it changes. */
function watch({ sb }: typeof import('../portal/sb.ts')) {
  let was: string | null | undefined
  sb?.auth.onAuthStateChange((_, s) => {
    const now = s?.user.id ?? null
    set({ login: s?.user.email ?? null })
    if (was !== undefined && was !== now) {
      if (!now) forget()
      reconnect()
    } else if (was === undefined && now && get().phase === 'play' && get().conn === 'online' && !get().account) {
      // The account form can finish signing up before this lazy listener is installed.
      // If we are already online as a guest, reconnect so its current avatar transfers to the new ID.
      reconnect()
    }
    was = now
  })
}
/** The wallet behind this browser may be the account's own, so a guest starts over with a new one. */
function forget() {
  dropToken()
  saveLocal('known', '')
  saveLocal('owned', [])
  saveLocal('items', STARTER_ITEMS)
  set({ account: null, owned: [], items: STARTER_ITEMS, hold: null, coins: 0, daily: false, topups: [] })
}

/** For the hello: who is signed in, if anyone. */
export async function authToken(): Promise<string | undefined> {
  if (!loading && !stored() && !arrived) return
  const { sb } = await supabase()
  const r = await sb?.auth.getSession().catch(() => null)
  return r?.data.session?.access_token
}
/** At page load, so the homepage knows who is there. */
export async function wake() {
  if (!stored() && !arrived) return
  const { arrived: link } = await supabase()
  const business = get().wants === 'shop'
  if (link.recovering || link.error) return business ? undefined : set({ modal: { k: 'account' } })
  if (arrived && !business) set({ modal: { k: 'account' } })
}
export const signOut = async () => void (await supabase()).sb?.auth.signOut({ scope: 'local' })
