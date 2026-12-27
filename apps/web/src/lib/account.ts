import { type AvatarLook, STARTER_ITEMS, cleanText, hill, NAME_MAX, sanitizeLook, spawnAt } from '@winter-fest/shared'
import { dropToken, loadLocal, saveCharacter, saveLocal } from './cookies.ts'
import { leaveSeat } from './fun.ts'
import { reconnect } from './net.ts'
import { me } from './runtime.ts'
import { forgetSpot } from './spot.ts'
import { type Session, arrived, getSession, onSession, signOut as leave } from './login.ts'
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
  if (s) void dress(s)
})
/** The account whose saved name and avatar went up on the homepage. */
let shown = ''
export const shownFor = () => shown || undefined
/** On the homepage, someone who signs in sees the name and avatar they left with. This browser may know neither. */
async function dress(s: Session) {
  if (get().phase !== 'create' || loadLocal('known', '') === s.user.id || shown === s.user.id) return
  const before = get().draft
  const got = await fetch('/api/me', { headers: { authorization: `Bearer ${s.token}` }, signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? r.json() : null), () => null).catch(() => null) as { name: string; look: AvatarLook; owned: string[] } | null
  const name = cleanText(got?.name ?? '', NAME_MAX)
  // Not over something they changed meanwhile, nor for someone who left. The game then restores it as they enter
  if (!got || !name || get().phase !== 'create' || get().draft !== before || was !== s.user.id) return
  shown = s.user.id
  const me = { name, look: sanitizeLook(got.look) }
  saveCharacter(me)
  set({ draft: me, owned: got.owned })
}
/** The wallet behind this browser may be the account's own, so a guest starts over with a new one. */
function forget() {
  shown = ''
  dropToken()
  saveLocal('known', '')
  saveLocal('owned', [])
  saveLocal('items', STARTER_ITEMS)
  set({ account: null, owned: [], items: STARTER_ITEMS, hold: null, coins: 0, daily: false, topups: [], following: null })
  // And somewhere new, as on a first visit
  forgetSpot()
  leaveSeat(true)
  const at = spawnAt()
  me.pos.set(at.x, hill(at.x, at.z), at.z)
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
