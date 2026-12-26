import { loadLocal, saveLocal } from './cookies.ts'

/**
 * Who is signed in. The server (auth.ts) keeps the session in a cookie this page cannot read, and tells it here
 * with the token the game server and My stall ask for. Nothing but a yes or no is stored in the browser.
 */
export interface Session { token: string; user: { id: string; email: string } }

const url = new URL(location.href)
const hash = new URLSearchParams(url.hash.slice(1))
const LINK_ERRORS: Record<string, string> = { TOKEN_EXPIRED: 'it is too old', INVALID_TOKEN: 'it is too old or was replaced by a newer one', USER_NOT_FOUND: 'it was replaced by a newer one' }
/** What an email link brought along, read once before the address bar is tidied. `reset` lets them choose a new password. */
export const arrived = {
  confirmed: url.searchParams.has('confirmed'),
  reset: url.searchParams.get('reset') ?? '',
  error: url.searchParams.has('confirmed') && url.searchParams.has('error') ? (LINK_ERRORS[url.searchParams.get('error')!] ?? 'please ask for a new one')
    // Emails sent before the move from Supabase come back with these
    : hash.get('type') === 'recovery' || hash.has('error_description') ? 'it is from before we moved our accounts' : '',
}
if (arrived.confirmed || arrived.reset || hash.has('access_token') || hash.has('error_description')) {
  for (const k of ['confirmed', 'reset', 'error']) url.searchParams.delete(k)
  history.replaceState(null, '', url.pathname + url.search)
}

/** The login Supabase left in this browser, or in an old email link. Traded once for one of ours. */
function oldLogin(): string | null {
  if (hash.get('type') !== 'recovery' && hash.get('refresh_token')) return hash.get('refresh_token')
  try {
    const kept = JSON.parse(localStorage.getItem(OLD) ?? 'null') as { refresh_token?: unknown } | null
    return typeof kept?.refresh_token === 'string' ? kept.refresh_token : null
  } catch {
    return null
  }
}
const OLD = 'sb-pxfajbngketspvacskeu-auth-token'
function forgetOld() {
  hash.delete('refresh_token')
  try { localStorage.removeItem(OLD) } catch { /* private window */ }
}

const FAILED = 'We could not be reached. Check your connection and try again.'
async function auth<T>(path: string, body?: object): Promise<T> {
  const r = await fetch(`/api/auth${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined).catch(() => null)
  const got = (await r?.json().catch(() => null)) as (T & { message?: string; code?: string }) | null
  if (!r?.ok) throw Object.assign(new Error(got?.code === 'EMAIL_NOT_VERIFIED' ? 'Confirm your email first. We sent you a link; check your spam folder too.' : (got?.message ?? FAILED)), { status: r?.status ?? 0 })
  return got as T
}

const maybeKept = () => loadLocal('login', false)
let now: Session | null | undefined
let asking: Promise<Session | null> | null = null
const listeners = new Set<(s: Session | null) => void>()
function change(s: Session | null) {
  if (maybeKept() !== (s !== null)) saveLocal('login', s !== null)
  if (now !== undefined && now?.token === s?.token) return s
  now = s
  for (const tell of listeners) tell(s)
  return s
}
/** Calls back now if it is known who is signed in, and at every change. */
export function onSession(tell: (s: Session | null) => void) {
  listeners.add(tell)
  if (now !== undefined) tell(now)
  return () => void listeners.delete(tell)
}
/** Is it worth asking the server? Guests never do. */
export const maybeSignedIn = () => maybeKept() || arrived.confirmed || oldLogin() !== null

async function ask(): Promise<Session | null> {
  const old = oldLogin()
  if (old) {
    // One tab at a time, as each of these logins can be traded only once
    const trade = async () => {
      if (oldLogin() !== old) return
      const failed = await auth('/carry', { refresh: old }).then(() => 0, (e: { status: number }) => e.status)
      // Left for the next visit when the server could not say
      if (failed === 0 || failed === 401) forgetOld()
    }
    await (navigator.locks ? navigator.locks.request('wf-carry', trade) : trade())
  }
  const got = await auth<{ session: { token: string }; user: { id: string; email: string } } | null>('/get-session')
  return got && { token: got.session.token, user: { id: got.user.id, email: got.user.email } }
}
/** Who is signed in. Asks the server the first time; when that fails they count as a guest until the next time. */
export async function getSession(): Promise<Session | null> {
  if (now !== undefined) return now
  if (!maybeSignedIn()) return change(null)
  asking ??= ask().then(change).catch(() => null).finally(() => { asking = null })
  return asking
}
/** After signing in or out, here or in another tab, or when the server says a session is over. */
export const again = async () => void change(await ask())
window.addEventListener('storage', (e) => { if (e.key === 'wf_login' && now !== undefined) void again().catch(() => {}) })

export async function signIn(email: string, password: string) {
  await auth('/sign-in/email', { email, password, callbackURL: '/?confirmed' })
  // Else a login left from Supabase could take over from this one later
  forgetOld()
  await again()
}
/** `back` is where the link in the email leads. `claim` is the guest wallet the ID takes over. */
export const signUp = (email: string, password: string, back: string, claim?: string) => auth('/sign-up/email', { email, password, name: '', callbackURL: back, ...(claim && { claim }) })
export const forgotPassword = (email: string, back: string) => auth('/request-password-reset', { email, redirectTo: back })
/** Goes with the link that was opened. They sign in with the new password after it. */
export async function resetPassword(newPassword: string) {
  await auth('/reset-password', { token: arrived.reset, newPassword })
  arrived.reset = ''
}
export async function signOut() {
  await auth('/sign-out', {})
  forgetOld()
  change(null)
}
