import { STARTER_ITEMS } from '@winter-fest/shared'
import { dropToken, saveLocal } from './cookies.ts'
import { reconnect } from './net.ts'
import { arrived, getSession, onSession, signOut as leave } from './login.ts'
import { get, set, toast } from './store.ts'

/** Keeps the fest in step with the login, wherever on the page it changes. */
let was: string | null | undefined
onSession((s) => {
  const now = s?.user.id ?? null
  set({ login: s?.user.email ?? null })
  if (was !== undefined && was !== now) {
    if (!now) forget()
    reconnect()
  } else if (was === undefined && now && get().phase === 'play' && get().conn === 'online' && !get().account) {
    // Already here as a guest because the first try to ask failed. Reconnecting takes the avatar along to the ID.
    reconnect()
  }
  was = now
})
/** The wallet behind this browser may be the account's own, so a guest starts over with a new one. */
function forget() {
  dropToken()
  saveLocal('known', '')
  saveLocal('owned', [])
  saveLocal('items', STARTER_ITEMS)
  set({ account: null, owned: [], items: STARTER_ITEMS, hold: null, coins: 0, daily: false, topups: [] })
}

/** For the hello: who is signed in, if anyone. */
export const authToken = async (): Promise<string | undefined> => (await getSession())?.token
/** At page load, so the homepage knows who is there. */
export async function wake() {
  const link = arrived.confirmed || arrived.reset !== '' || arrived.error !== ''
  await getSession()
  if (link && get().wants !== 'shop') set({ modal: { k: 'account' } })
}
export const signOut = () => leave().catch((e: Error) => toast(e.message))
