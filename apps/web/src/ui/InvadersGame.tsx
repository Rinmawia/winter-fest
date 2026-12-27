import { INV_CREW, INV_H, INV_W, type InvShip, seatOf, teamOf } from '@winter-fest/shared'
import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { crewNews } from '../lib/crew.ts'
import { send } from '../lib/net.ts'
import { serverNow } from '../lib/runtime.ts'
import { loadLocal, saveLocal } from '../lib/cookies.ts'
import { get, NO_SCORES, set, toast, useStore } from '../lib/store.ts'
import { rectOf } from '../lib/rect.ts'
import { Face } from './Face.tsx'
import { Icon } from './Icon.tsx'
import { CREW_COLORS, invaders, SNACKS_FOR_BOMB, type InvPad } from './invaders.ts'
import { usePeople } from './people.tsx'

const KEYS: Record<string, 'left' | 'right' | 'up' | 'down'> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' }
/** Mouse, finger and keys on the game's canvas. Returns how to let go of them again. */
function steer(c: HTMLCanvasElement, pad: InvPad) {
  const at = (e: PointerEvent) => {
    pad.touch = e.pointerType === 'touch'
    if (pad.touch && !e.buttons) return
    const r = rectOf(c)
    pad.x = ((e.clientX - r.left) / r.width) * INV_W
    pad.y = ((e.clientY - r.top) / r.height) * INV_H
  }
  const down = (e: PointerEvent) => { at(e); c.setPointerCapture(e.pointerId) }
  const up = (e: PointerEvent) => { if (e.pointerType === 'touch') pad.x = pad.y = null }
  const key = (on: boolean) => (e: KeyboardEvent) => {
    if (on && e.target instanceof HTMLInputElement) return
    const k = KEYS[e.code]
    if (k) { pad[k] = on; if (on) pad.x = pad.y = null }
    else if (e.code === 'Space') { if (on && !e.repeat) pad.bomb = true }
    else return
    e.preventDefault()
  }
  const kd = key(true)
  const ku = key(false)
  const off = () => { pad.left = pad.right = pad.up = pad.down = false }
  c.addEventListener('pointerdown', down)
  c.addEventListener('pointermove', at)
  c.addEventListener('pointerup', up)
  c.addEventListener('pointercancel', up)
  addEventListener('keydown', kd)
  addEventListener('keyup', ku)
  addEventListener('blur', off)
  return () => {
    c.removeEventListener('pointerdown', down)
    c.removeEventListener('pointermove', at)
    c.removeEventListener('pointerup', up)
    c.removeEventListener('pointercancel', up)
    removeEventListener('keydown', kd)
    removeEventListener('keyup', ku)
    removeEventListener('blur', off)
  }
}

/** The last word on a run. If the connection is down just then, it goes out once it is back. */
function finalScore(score: number) {
  const post = () => send({ t: 'score', game: 'invaders', score, final: true })
  if (get().conn === 'online') return post()
  const unsub = useStore.subscribe((s) => { if (s.conn === 'online') { unsub(); post() } })
}

/** Frost Invaders: alone, or in a crew with people you invite. */
export function InvadersGame() {
  const top = useStore((s) => s.scores.invaders) ?? NO_SCORES
  const crew = useStore((s) => s.invCrew)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pad = useRef<InvPad>({ x: null, y: null, touch: false, left: false, right: false, up: false, down: false, bomb: false })
  const [solo, setSolo] = useState<'ready' | 'on' | 'over'>('ready')
  const [hud, setHud] = useState({ score: 0, bombs: 0, snacks: 0, wave: 1 })
  const [ships, setShips] = useState<InvShip[]>([])
  const [best, setBest] = useState(() => loadLocal('best_invaders', 0))
  const [inviting, setInviting] = useState(false)
  const inCrew = crew !== null
  const seed = crew?.run?.seed
  const playing = inCrew ? seed !== undefined : solo === 'on'

  useEffect(() => { if (inCrew) setSolo('ready') }, [inCrew])
  // Closing the game is leaving the crew
  useEffect(() => () => {
    if (!get().invCrew) return
    send({ t: 'invLeave' })
    set({ invCrew: null })
  }, [])

  useEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, devicePixelRatio)
    c.width = INV_W * dpr
    c.height = INV_H * dpr
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    // The clock from the welcome can be seconds off when the page was busy loading. The run's own news
    // corrects it: the message that took the least time on the way is the closest to the truth.
    let ahead: number | null = null
    const game = invaders(inCrew ? {
      me: get().myId, now: () => (ahead === null ? serverNow() : Date.now() + ahead),
      place: (id) => Math.max(0, get().invCrew?.members.indexOf(id) ?? 0),
      name: (id) => get().players[id]?.name ?? 'Player',
    } : undefined)
    game.draw(g)
    if (!playing) return
    setHud({ score: 0, bombs: game.bombs, snacks: 0, wave: 1 })
    setShips([])
    // A crew's score is the server's to keep, on one line for all of them
    if (!inCrew) send({ t: 'gameStart', game: 'invaders' })
    const p = pad.current
    Object.assign(p, { x: null, y: null, left: false, right: false, up: false, down: false, bomb: false })
    const letGo = steer(c, p)
    const sync = () => { const run = get().invCrew?.run; if (run) game.setRun(run) }
    let unsub = () => {}
    if (inCrew) {
      sync()
      unsub = useStore.subscribe((s, was) => { if (s.invCrew !== was.invCrew) sync() })
      crewNews.hear = (m) => { ahead = Math.max(ahead ?? -Infinity, m.now - Date.now()); game.news(m); setShips(m.ships) }
    }
    let raf = 0
    let last = performance.now()
    let shown = ''
    let sent = 0
    let posted = 0
    let postedAt = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000)
      last = now
      const on = game.step(dt, p)
      game.draw(g)
      if (game.sound) { blip(game.sound); game.sound = null }
      const key = `${game.score}|${game.bombs}|${game.snacks}|${game.wave}`
      if (key !== shown) { shown = key; setHud({ score: game.score, bombs: game.bombs, snacks: game.snacks, wave: game.wave }) }
      // Alone, a word now and then shows the server somebody is still here
      if (now - sent > (inCrew ? 100 : 30_000)) { sent = now; send({ t: 'inv', ...game.take() }) }
      // The board follows along, so nothing is lost if the page closes
      if (!inCrew && game.score > posted && now - postedAt > 3000 && get().conn === 'online') { posted = game.score; postedAt = now; send({ t: 'score', game: 'invaders', score: posted }) }
      if (on) raf = requestAnimationFrame(loop)
      else setSolo('over')
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      letGo()
      unsub()
      crewNews.hear = null
      if (!inCrew) finalScore(game.score)
      const n = Math.max(loadLocal('best_invaders', 0), game.score)
      saveLocal('best_invaders', n)
      setBest(n)
    }
  }, [playing, inCrew, seed])

  const invite = () => {
    if (!inCrew) send({ t: 'invNew' })
    setInviting(!inviting || !inCrew)
    blip('tap')
  }
  const host = crew?.host === myId
  const last = crew?.last
  const full = (crew?.members.length ?? 0) >= INV_CREW
  return (
    <div className="arcade">
      <div className="cabinet">
        <canvas ref={canvas} aria-label="Frost Invaders" />
        {!playing && !crew && (
          <div className="cabinet-over">
            {solo === 'over' ? <><b>{hud.score}</b><span>{hud.score > 0 && hud.score >= best ? 'New personal best' : `Your best is ${best}`} · wave {hud.wave}</span></> : <span>Furry invaders from space are after the fest. Fight them off alone or with up to {INV_CREW - 1} friends.</span>}
            <button className="btn primary" onClick={() => setSolo('on')}>{solo === 'over' ? 'Play solo again' : 'Play solo'}</button>
            <button className="btn" onClick={invite}><Icon n="users" size={18} />Play with friends</button>
          </div>
        )}
        {!playing && crew && (
          <div className="cabinet-over">
            {last ? <><span>Your crew reached wave {last.wave} with {last.list.reduce((n, r) => n + r.score, 0)} points</span><ol className="inv-result">{last.list.map((r) => <li key={r.id}><span>{r.name}</span><strong>{r.score}</strong></li>)}</ol></> : <span>{crew.members.length > 1 ? 'Your crew is ready.' : 'Invite people, then start when they are here.'}</span>}
            {host
              ? <button className="btn primary" onClick={() => send({ t: 'invGo' })}>{last ? 'Play again' : crew.members.length > 1 ? `Start with ${crew.members.length} players` : 'Start'}</button>
              : <span>Waiting for {players[crew.host]?.name ?? 'the host'} to start</span>}
            {!full && <button className="btn" onClick={() => setInviting(true)}><Icon n="users" size={18} />Invite players</button>}
          </div>
        )}
      </div>
      <div className="scores">
        <InvAsks />
        <div className="inv-now">
          <p className="now">Score <b>{hud.score}</b></p>
          {playing && (
            <button className="btn inv-bomb" disabled={!hud.bombs} onClick={(e) => { pad.current.bomb = true; e.currentTarget.blur() }} aria-label={`Snow bomb, ${hud.bombs} left`}>
              <i aria-hidden="true" />{hud.bombs}<small>{hud.snacks}/{SNACKS_FOR_BOMB} momos</small>
            </button>
          )}
        </div>
        {crew && (
          <ul className="inv-crew" aria-label="Your crew">
            {crew.members.map((id, i) => {
              const s = ships.find((x) => x.id === id)
              return (
                <li key={id} style={{ '--c': CREW_COLORS[i] } as React.CSSProperties}>
                  <span>{id === myId ? 'You' : players[id]?.name ?? 'Player'}{id === crew.host && <small> host</small>}</span>
                  {playing && s && <b>{s.l > 0 ? `${'♥'.repeat(Math.min(5, s.l))} ${s.s}` : `out ${s.s}`}</b>}
                </li>
              )
            })}
          </ul>
        )}
        <div className="inv-acts">
          {!full && <button className="btn" aria-expanded={inviting && inCrew} onClick={invite}><Icon n="users" size={18} />{inviting && inCrew ? 'Hide the list' : 'Invite players'}</button>}
          {crew && <button className="btn" onClick={() => { setInviting(false); send({ t: 'invLeave' }) }}>Leave crew</button>}
        </div>
        {inviting && crew && !full && <InvitePeople members={crew.members} />}
        <p className="hint">Drag, move the mouse or use the arrow keys to fly; your sleigh shoots by itself. Green boxes make your gun stronger, momos are worth points, and {SNACKS_FOR_BOMB} of them make a snow bomb (space or the bomb button). A yeti waits every sixth wave.{crew && ' If you are out, you come back when your crew clears the wave. The high scores show your crew on one line, with your points added up.'}</p>
        <h3>High scores</h3>
        <ol>{top.length ? top.map((s, i) => <li key={i}><span>{s.name}</span><b>{s.score}</b></li>) : <li>Nobody yet. Be first!</li>}</ol>
      </div>
    </div>
  )
}

/** Pick people to ask into the crew. Your contacts come first. */
function InvitePeople({ members }: { members: string[] }) {
  const { list, search } = usePeople()
  const contacts = useStore((s) => s.contacts)
  const war = useStore((s) => s.war)
  const blocked = useStore((s) => s.blocked)
  const [sent, setSent] = useState<string[]>([])
  const tags = new Set(contacts.map((c) => c.tag))
  const people = list
    .filter((p) => !blocked.includes(p.id) && !members.includes(p.id) && !seatOf(war, p.id) && teamOf(war, p.id) < 0)
    .sort((a, b) => Number(tags.has(b.tag)) - Number(tags.has(a.tag)))
  const ask = (id: string) => {
    send({ t: 'invAsk', to: id })
    setSent((x) => [...x, id])
    // They may have missed it, so it can be sent again after a while
    setTimeout(() => setSent((x) => x.filter((y) => y !== id)), 20_000)
    blip('tap')
  }
  return (
    <>
      {search}
      <ul className="near inv-people">
        {!people.length && <li className="empty">Nobody free to invite right now.</li>}
        {people.map((p) => (
          <li key={p.id}>
            <button className="btn" disabled={sent.includes(p.id)} onClick={() => ask(p.id)}>
              <Face name={p.name} look={p.look} size={32} />{p.name}{tags.has(p.tag) && <small className="tag"> contact</small>}<b className="end">{sent.includes(p.id) ? 'Invited' : 'Invite'}</b>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Someone wants you in their crew. Saying yes opens the game wherever you are. */
export function InvAsks() {
  const asks = useStore((s) => s.invAsks)
  const players = useStore((s) => s.players)
  useEffect(() => {
    if (!asks.length) return
    const t = setInterval(() => { if (get().invAsks.some((a) => a.until <= Date.now())) set((s) => ({ invAsks: s.invAsks.filter((a) => a.until > Date.now()) })) }, 1000)
    return () => clearInterval(t)
  }, [asks.length])
  const drop = (from: string) => set({ invAsks: get().invAsks.filter((a) => a.from !== from) })
  const join = (from: string) => {
    drop(from)
    if (teamOf(get().war, get().myId) >= 0) return toast('Finish your match first.')
    send({ t: 'invJoin', from })
    blip('good')
  }
  return asks.map((a) => (
    <div key={`i${a.from}`} className="panel" role="alertdialog" aria-label="Game invite">
      <p><b>{players[a.from]?.name ?? 'Someone'}</b> invites you to play Frost Invaders together.</p>
      <div className="inv-acts"><button className="btn" onClick={() => drop(a.from)}>No thanks</button><button className="btn primary" onClick={() => join(a.from)}>Join</button></div>
    </div>
  ))
}
