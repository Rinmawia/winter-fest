import { REWARDS } from '@winter-fest/shared'
import { useState } from 'react'
import { signOut } from '../lib/account.ts'
import { walletName } from '../lib/cookies.ts'
import { set, useStore } from '../lib/store.ts'
import { Field, NewPassword, check, useTask } from './bits.tsx'
import { arrived, sb, useSession } from './sb.ts'

/** Create ID and sign in, for players. The same login also opens My stall and Admin. */
export default function Account({ why }: { why?: string }) {
  const { session, recovering, recovered } = useSession()
  const account = useStore((s) => s.account)
  const inside = useStore((s) => s.phase === 'play')
  const wallet = useStore((s) => s.wallet)
  const coins = useStore((s) => s.coins)
  if (!sb) return <p>Accounts are not set up yet.</p>
  if (session === null) return <p>Loading…</p>
  if (!session) return <Forms why={why} />
  if (recovering) return <NewPassword done={recovered} />
  return (
    <>
      <p className="note good">Signed in as <b className="wallet">{session.user.email}</b></p>
      {inside ? <dl className="facts"><dt>Coins</dt><dd>{coins.toLocaleString('en-IN')}</dd><dt>Wallet ID</dt><dd className="wallet">{wallet}</dd></dl>
        : <p>Press Enter now and your avatar, items and coins are there. New IDs get {REWARDS.signup} coins.</p>}
      {inside && !account && <p className="note warn">One moment, your account is loading.</p>}
      <p className="hint">Your name, avatar, items and coins are saved to this ID. Sign in on any device to have them there.</p>
      <div className="menu">
        {inside && <button className="btn" onClick={() => set({ modal: { k: 'coins' } })}>Top up coins</button>}
        {inside && <button className="btn" onClick={() => set({ modal: { k: 'daily' } })}>Daily coins</button>}
        <button className="btn" onClick={() => void signOut()}>Sign out</button>
      </div>
    </>
  )
}

function Forms({ why }: { why?: string }) {
  const [mode, setMode] = useState<'up' | 'in' | 'forgot'>(arrived.error ? 'in' : 'up')
  const { busy, run, note, setError } = useTask()
  const go = (m: typeof mode) => () => { setMode(m); setError('') }
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = String(f.get('email')).trim()
    const password = String(f.get('password') ?? '')
    const back = `${location.origin}/`
    void run(async () => {
      if (mode === 'forgot') {
        check(await sb!.auth.resetPasswordForEmail(email, { redirectTo: back }))
        return 'If that email has an ID, a reset link is on its way.'
      }
      if (mode === 'in') return void check(await sb!.auth.signInWithPassword({ email, password }))
      const { data } = check(await sb!.auth.signUp({ email, password, options: { emailRedirectTo: back, data: { claim: await walletName() } } }))
      if (!data.session) return `Almost there. We sent a link to ${email}. Open it to confirm, and your ${REWARDS.signup} coins are waiting. If you already have an ID, sign in instead.`
    })
  }
  return (
    <form onSubmit={submit}>
      {mode !== 'forgot' && <div className="seg"><button type="button" aria-pressed={mode === 'up'} onClick={go('up')}>Create ID</button><button type="button" aria-pressed={mode === 'in'} onClick={go('in')}>Sign in</button></div>}
      <p>{mode === 'up' ? (why ?? `Save your avatar, name, items and coins, and get ${REWARDS.signup} coins to start with.`) : mode === 'in' ? 'Welcome back. Your avatar, items and coins come with you.' : 'We send you a link to choose a new password.'}</p>
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      {mode !== 'forgot' && <Field key={mode} label="Password" name="password" type="password" minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} hint={mode === 'up' ? 'At least 8 characters' : undefined} required />}
      {note ?? (arrived.error && <p className="note bad" role="alert">That email link did not work: {arrived.error}. Sign in, or ask for a new link.</p>)}
      <button className="btn primary" disabled={busy}>{mode === 'up' ? 'Create ID' : mode === 'in' ? 'Sign in' : 'Send reset link'}</button>
      {mode === 'up' && <p className="hint">By signing up you confirm you are 18 or older and agree to the <a href="/terms" target="_blank" rel="noopener">Terms</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>.</p>}
      {mode !== 'up' && <button type="button" className="text-btn" onClick={go(mode === 'in' ? 'forgot' : 'in')}>{mode === 'in' ? 'Forgot password' : 'Back to sign in'}</button>}
    </form>
  )
}
