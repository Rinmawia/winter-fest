import { type AvatarLook, GENDERS, type Gender, NAME_MAX, cleanText, defaultLook, wearable } from '@winter-fest/shared'
import { useEffect, useLayoutEffect, useState } from 'react'
import logo from '../assets/winterfest.svg'
import tlangmi from '../assets/tlangmi.svg'
import { arrived } from '../lib/login.ts'
import { soundOut, startAudio } from '../lib/audio.ts'
import { killed } from '../lib/crash.ts'
import { prepareStream, unlockStream } from '../scene/MainScreen.tsx'
import { loadCharacter, saveCharacter, saveLocal } from '../lib/cookies.ts'
import { connect } from '../lib/net.ts'
import { lastSpot } from '../lib/spot.ts'
import { get, set, useStore } from '../lib/store.ts'
import { randomLook } from '@winter-fest/shared'
import { PolicyLinks } from './Coins.tsx'
import { Icon } from './Icon.tsx'
import { Model } from './Model.tsx'

/** What each side of the toggle was wearing, so flipping back does not lose an edited look. */
const kept: Partial<Record<Gender, AvatarLook>> = {}

/** Into the fest, under a name that is fine. */
function goIn(name: string, look: AvatarLook) {
  const { owned, wants } = get()
  const me = { name, look: wearable(look, owned) }
  saveCharacter(me)
  set({ me, draft: me, phase: 'play', loading: true, ...(wants && { phone: wants, wants: null }) })
  connect()
}
/** They were in the fest when the page loaded again, so they go straight back. */
const goesBack = lastSpot !== null && !killed && !arrived.confirmed && !arrived.reset && !arrived.error
/** Going back takes no tap, and browsers want one before sound. The stage looks after itself, see MainScreen. */
function soundAtTap() {
  const kinds = ['touchend', 'click', 'keydown'] as const
  const tap = () => {
    startAudio()
    if (soundOut()?.ctx.state === 'running') return stop()
    // It says so a moment later
    setTimeout(() => { if (soundOut()?.ctx.state === 'running') stop() }, 300)
  }
  const stop = () => kinds.forEach((k) => window.removeEventListener(k, tap, true))
  kinds.forEach((k) => window.addEventListener(k, tap, true))
}

/** The first page: your avatar, your name, and the way in. */
export function Home() {
  const { name, look } = useStore((s) => s.draft)
  const gender = useStore((s) => s.gender)
  const pickGender = (g: Gender) => {
    if (g === gender) return
    kept[gender] = look
    saveLocal('gender', g)
    set({ gender: g, draft: { name, look: kept[g] ?? defaultLook(g) } })
  }
  const login = useStore((s) => s.login)
  const wants = useStore((s) => s.wants)
  const [missing, setMissing] = useState(false)
  // The stage player waits here, quiet, so the Enter tap can turn its sound on
  useEffect(prepareStream, [])
  // Before anything is drawn, so this page does not flash by
  useLayoutEffect(() => {
    const was = goesBack && loadCharacter()
    if (!was) return
    prepareStream()
    soundAtTap()
    goIn(was.name, was.look)
  }, [])

  const enter = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = cleanText(name, NAME_MAX)
    if (!clean) {
      setMissing(true)
      document.getElementById('avatar-name')?.focus()
      return
    }
    // This tap is the user gesture that lets audio start, the stage stream's included
    startAudio()
    unlockStream(true)
    goIn(clean, look)
  }
  return (
    <form className="home-page" onSubmit={enter}>
      <Sky />
      <header><img src={logo} alt="Winter Fest" className="logo" /></header>
      <div className="model"><Model look={look} /></div>
      <div className="home-form">
        <div className="seg gender" role="radiogroup" aria-label="Avatar">
          {GENDERS.map((g) => <button key={g} type="button" role="radio" aria-checked={gender === g} onClick={() => pickGender(g)}>{g === 'male' ? 'Male' : 'Female'}</button>)}
        </div>
        <div className="home-row">
          <button type="button" className="btn soft grow" onClick={() => set({ editing: true })}>Edit Avatar</button>
          <button type="button" className="orb" aria-label="Surprise me" title="Surprise me" onClick={() => set({ draft: { name, look: randomLook(Math.random, gender) } })}><Icon n="dice" /></button>
        </div>
        <input id="avatar-name" value={name} maxLength={NAME_MAX} autoComplete="nickname" placeholder="Enter name" aria-label="Your name" aria-invalid={missing}
          onChange={(e) => { set({ draft: { name: e.target.value, look } }); setMissing(false) }} />
        {missing && <p className="bad" role="alert">Pick a name to go in.</p>}
        {wants && <p className="hint">Enter, and your phone opens {wants === 'admin' ? 'Admin' : 'My stall'}.</p>}
        <p className="age-note"><b>18+</b> For adults only. By entering you agree to the <a href="/terms" target="_blank" rel="noopener">Terms</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>.</p>
        <PolicyLinks />
        <a className="by" href="/about" target="_blank" rel="noopener" aria-label="By Tlangmi.co"><img src={tlangmi} alt="Tlangmi.co" /></a>
      </div>
      <footer className="home-bar">
        <button type="button" className="btn line" onClick={() => set({ modal: { k: 'account' } })}>{login ? <><Icon n="user" size={18} /><span className="cut">{login}</span></> : 'Create ID'}</button>
        <button type="submit" className="btn primary">Enter now</button>
      </footer>
    </form>
  )
}

/** Northern lights over the hills. */
export function Sky() {
  return (
    <div className="sky-back" aria-hidden="true">
      <i className="glow a" /><i className="glow b" />
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice">
        {Array.from({ length: 70 }, (_, i) => <circle key={i} cx={(i * 331) % 1200} cy={(i * 197) % 520} r={0.8 + (i % 4) * 0.4} fill="#fff" opacity={0.18 + (i % 5) * 0.1} />)}
        <path d="M0 610q170-110 330-40t330-60 300 40 240-50v300H0z" fill="#10332b" />
        {Array.from({ length: 34 }, (_, i) => { const x = (i * 36.5) % 1200; const h = 34 + ((i * 29) % 44); const y = 640 + ((i * 17) % 34); return <path key={i} d={`M${x} ${y - h}l${h * 0.3} ${h}h${-h * 0.6}z`} fill="#0b2620" /> })}
        <path d="M0 690q220-60 430-16t400-10 370-20v160H0z" fill="#163f35" />
      </svg>
      {Array.from({ length: 22 }, (_, i) => <b key={i} style={{ left: `${(i * 47) % 100}%`, animationDelay: `${-(i * 1.7) % 14}s`, animationDuration: `${11 + (i % 6) * 2}s`, scale: String(0.5 + (i % 4) * 0.3) }} />)}
    </div>
  )
}
