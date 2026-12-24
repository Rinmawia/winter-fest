import { useCallback, useEffect, useRef, useState } from 'react'
import './portal.css'
import { arrived, sb } from './sb.ts'

/** Asks once more on the button itself before doing something that stings. */
export function Sure({ label, ask, onClick }: { label: string; ask: string; onClick: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return <button type="button" className="btn danger" onClick={() => { if (armed) onClick(); setArmed(!armed) }}>{armed ? ask : label}</button>
}
/** `waiting` puts a number on tabs with something to look at. `sub` is the row of smaller ones inside a tab. */
export function Tabs<T extends string>({ all, tab, pick, waiting, sub }: { all: readonly T[]; tab: T; pick: (t: T) => void; waiting?: Partial<Record<T, number>>; sub?: boolean }) {
  const row = useRef<HTMLDivElement>(null)
  // The row scrolls sideways on a phone, so bring the open tab into sight
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-selected=true]')
    if (on) row.current!.scrollLeft = on.offsetLeft - (row.current!.clientWidth - on.offsetWidth) / 2
  }, [tab])
  return <div ref={row} className={sub ? 'tabs sub' : 'tabs'} role="tablist">{all.map((t) => <button key={t} role="tab" aria-selected={t === tab} onClick={() => pick(t)}>{t}{waiting?.[t] ? <em aria-label={`${waiting[t]} waiting`}>{waiting[t]}</em> : null}</button>)}</div>
}
export function Field({ label, hint, ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="field"><span>{label}{!p.required && p.type !== 'password' && <i> optional</i>}</span><input {...p} />{hint && <small>{hint}</small>}</label>
}

/** Runs something slow, with the button disabled meanwhile and any error shown. */
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const run = async (work: () => Promise<string | void>) => {
    setBusy(true)
    setError('')
    setDone('')
    try {
      setDone((await work()) ?? '')
    } catch (e) {
      setError(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e))
    }
    setBusy(false)
  }
  return { busy, run, setError, note: error ? <p className="note bad" role="alert">{error}</p> : done ? <p className="note good" role="status">{done}</p> : null }
}

const check = <T extends { error: { message: string } | null }>(r: T): T => {
  if (r.error) throw new Error(r.error.message)
  return r
}
export { check }

export function SignIn({ register }: { register: boolean }) {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in')
  const { busy, run, note, setError } = useTask()
  const go = (m: typeof mode) => () => { setMode(m); setError('') }
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = String(f.get('email')).trim()
    const password = String(f.get('password') ?? '')
    const redirect = `${location.origin}/business`
    void run(async () => {
      if (mode === 'forgot') {
        check(await sb!.auth.resetPasswordForEmail(email, { redirectTo: redirect }))
        return 'If that email has an account, a reset link is on its way.'
      }
      if (mode === 'in') return void check(await sb!.auth.signInWithPassword({ email, password }))
      const { data } = check(await sb!.auth.signUp({ email, password, options: { emailRedirectTo: redirect } }))
      if (!data.session) return 'Almost there. Open the link we emailed you to confirm your address, then sign in. If you already have an account, sign in instead.'
    })
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create a business account' : 'Reset your password'}</h2>
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      {mode !== 'forgot' && <Field key={mode} label="Password" name="password" type="password" minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} hint={mode === 'up' ? 'At least 8 characters' : undefined} required />}
      {mode === 'up' && <p className="small">By signing up you confirm you are 18 or older and agree to the <a href="/terms" target="_blank" rel="noopener">Terms</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>.</p>}
      {note ?? (arrived.error && <p className="note bad" role="alert">That email link did not work: {arrived.error}. Sign in, or ask for a new link.</p>)}
      <button className="btn primary" disabled={busy}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
      <div className="links">
        {mode !== 'in' && <button type="button" onClick={go('in')}>Sign in instead</button>}
        {mode === 'in' && register && <button type="button" onClick={go('up')}>Register a business</button>}
        {mode === 'in' && <button type="button" onClick={go('forgot')}>Forgot password</button>}
      </div>
    </form>
  )
}

export function NewPassword({ done }: { done: () => void }) {
  const { busy, run, note } = useTask()
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault()
      const password = String(new FormData(e.currentTarget).get('password'))
      void run(async () => { check(await sb!.auth.updateUser({ password })); done() })
    }}>
      <h2>Choose a new password</h2>
      <Field label="New password" name="password" type="password" minLength={8} autoComplete="new-password" required />
      {note}
      <button className="btn primary" disabled={busy}>Save password</button>
    </form>
  )
}

/**
 * Saves by itself (Rin, 2026-12-24: My stall edits live, no Save button). `kick` asks for a save a moment after the
 * last change; saves never overlap, and one asked for during another runs right after it. `flush` saves now if
 * anything is waiting, and a change still waiting when the form closes is saved then too.
 */
export function useAutosave(work: () => Promise<void>, wait = 900) {
  const [state, setState] = useState<'idle' | 'wait' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')
  const job = useRef(work)
  job.current = work
  const timer = useRef<number | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const again = useRef(false)
  const ok = useRef(true)
  const go = useCallback(async (): Promise<void> => {
    timer.current = null
    if (running.current) { again.current = true; return running.current }
    setState('saving')
    running.current = (async () => {
      try { await job.current(); ok.current = true; setState('saved'); setError('') } catch (e) { ok.current = false; setState('error'); setError(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)) }
    })()
    await running.current
    running.current = null
    if (again.current) { again.current = false; await go() }
  }, [])
  const kick = useCallback(() => { if (timer.current !== null) clearTimeout(timer.current); setState('wait'); timer.current = window.setTimeout(() => void go(), wait) }, [go, wait])
  /** Saves what is waiting; true if the last save went through. */
  const flush = useCallback(async () => { if (timer.current !== null) { clearTimeout(timer.current); await go() } else if (running.current) await running.current; return ok.current }, [go])
  useEffect(() => () => { if (timer.current !== null) { clearTimeout(timer.current); void go() } }, [go])
  const note = state === 'error' ? <p className="note bad" role="alert">{error}</p>
    : <p className="small autosave" role="status">{state === 'wait' || state === 'saving' ? 'Saving…' : state === 'saved' ? '✓ All changes saved' : 'Changes save by themselves as you type.'}</p>
  return { kick, flush, note, busy: state === 'wait' || state === 'saving' }
}
