import { ARENA_MAPS, POD_NAMES, POD_SIZES, SIDE_NAMES, TEAMS, WAR, lobbyCrew, lobbyReady, seatOf, teamOf } from '@winter-fest/shared'
import type React from 'react'
import { useState } from 'react'
import { send } from '../lib/net.ts'
import { joinPod, leavePod, switchSide } from '../lib/pods.ts'
import { blip } from '../lib/audio.ts'
import { Face } from './Face.tsx'
import { usePeople } from './people.tsx'
import { serverNow } from '../lib/runtime.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'
import { mapThumb } from './mapThumbs.ts'

/** The three maps as picture cards. Players on a pod tap one to vote for their pod's match. */
export function MapCards({ compact = false }: { compact?: boolean }) {
  const war = useStore((s) => s.war)
  const myId = useStore((s) => s.myId)
  const at = seatOf(war, myId)
  const votes = at ? war.lobbies[at.pod].votes : {}
  const canVote = at !== null
  const mine = votes[myId]
  const count = ARENA_MAPS.map((_, i) => Object.values(votes).filter((v) => v === i).length)
  const top = Math.max(...count)
  return (
    <ul className={compact ? 'map-cards compact' : 'map-cards'} aria-label="Vote for a map">
      {ARENA_MAPS.map((m, i) => {
        const url = mapThumb(i)
        return (
          <li key={m.name}>
            <button aria-pressed={mine === i} disabled={!canVote} onClick={() => send({ t: 'warVote', map: i })} title={m.blurb}>
              <span className="mc-pic" style={{ background: `linear-gradient(135deg, ${m.floor[0]}, ${m.floor[1]})` }}>
                {url && <img src={url} alt="" draggable={false} />}
                {count[i] > 0 && <em className={count[i] === top ? 'lead' : ''}>{count[i]} {count[i] === 1 ? 'vote' : 'votes'}</em>}
                {mine === i && <i className="mc-tick"><Icon n="check" size={14} /></i>}
              </span>
              <b>{m.name}</b>
              {!compact && <small>{m.blurb}</small>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** On a pod: both teams, the host, the countdown, the map vote, and switching side or leaving. */
export function WarLobby() {
  const war = useStore((s) => s.war)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const [min, setMin] = useState(false)
  const at = seatOf(war, myId)
  if (!at) return null
  const l = war.lobbies[at.pod]
  const n = POD_SIZES[at.pod]
  const host = l.host === myId
  const left = Math.max(0, Math.ceil((l.startAt - serverNow()) / 1000))
  const busy = war.phase !== 'idle'
  const ready = lobbyReady(l)
  const full = l.sides.every((s) => s.length >= n)
  const title = l.startAt ? (left > 0 ? `Starting in ${left}s` : busy ? 'Next up, after the match in the arena' : 'Starting') : ready ? (host ? 'Ready when you are' : 'Waiting for the host to start') : `Needs a player on ${l.sides[0].length ? SIDE_NAMES[1] : SIDE_NAMES[0]}`
  // More time can be asked for while the clock runs and there is still room
  const canWait = !!l.startAt && left > 0 && !full && left < WAR.waitMax / 1000
  const canGo = host && ready && (!l.startAt || left > WAR.startMs / 1000)
  const hostName = host ? 'You host' : `Hosted by ${players[l.host]?.name ?? 'a player'}`
  // The ring empties as the countdown runs out
  const frac = l.startAt ? Math.min(1, left / (WAR.autoMs / 1000)) : 0
  return (
    <div className={min ? 'war-lobby panel min' : 'war-lobby panel'} role="status">
      <div className="wl-head">
        <div className={l.startAt ? 'wl-clock' : 'wl-clock idle'} style={{ '--k': frac } as React.CSSProperties}>
          <b>{l.startAt ? left : POD_NAMES[at.pod]}</b>
          <small>{l.startAt ? 'sec' : ''}</small>
        </div>
        <button className="wl-title" aria-expanded={!min} onClick={() => setMin(!min)} title={min ? 'Show the teams and maps' : 'Make this smaller'}>
          <b>{title}</b>
          <small>{POD_NAMES[at.pod]} · first to {WAR.rounds} rounds · {hostName}</small>
        </button>
        <button className="icon-btn wl-info" aria-label="How Gel Blaster War works" onClick={() => set({ modal: { k: 'war' } })}><Icon n="ticket" size={18} /></button>
      </div>
      <div className="wl-sides">
        {l.sides.map((ids, side) => (
          <div key={side} className={side === at.side ? 'mine' : ''} style={{ '--c': TEAMS[side].color } as React.CSSProperties}>
            <b>{SIDE_NAMES[side]}<em>{ids.length}/{n}</em></b>
            <ul>{ids.map((id) => <li key={id}>{players[id]?.name ?? 'Player'}{id === l.host && <small> host</small>}</li>)}{!ids.length && <li className="empty">Nobody yet</li>}</ul>
          </div>
        ))}
      </div>
      {host && !full && <p className="wl-hint"><Icon n="users" size={16} />{ready ? 'Wait for others to join, or invite others. The match starts when the countdown ends.' : 'Wait for others to join, or invite others. The countdown starts once each team has a player.'}</p>}
      <MapCards compact />
      <div className="wl-foot">
        {host && !l.startAt && <button className="btn primary" disabled={!ready} onClick={() => send({ t: 'warGo' })}>Start match</button>}
        {host && l.startAt > 0 && canGo && <button className="btn primary" onClick={() => send({ t: 'warGo' })}>Start now</button>}
        {canWait && <button className="btn" onClick={() => { send({ t: 'warWait' }); blip('tap') }}><Icon n="clock" size={18} />Wait +{WAR.waitMs / 1000}s</button>}
        <button className="btn" disabled={l.sides[1 - at.side].length >= n} onClick={switchSide}>Switch to {SIDE_NAMES[1 - at.side]}</button>
        <button className="btn" disabled={lobbyCrew(l).length >= n * 2} onClick={() => set({ modal: { k: 'warInvite' } })}><Icon n="users" size={18} />Invite</button>
        <button className="btn" onClick={leavePod}>Leave pod</button>
      </div>
    </div>
  )
}

/** Pick people to ask over. Your contacts come first, and anyone already playing is left out. */
export function WarInvite() {
  const { list, search } = usePeople()
  const contacts = useStore((s) => s.contacts)
  const war = useStore((s) => s.war)
  const blocked = useStore((s) => s.blocked)
  const [sent, setSent] = useState<string[]>([])
  const tags = new Set(contacts.map((c) => c.tag))
  const people = list
    .filter((p) => !blocked.includes(p.id) && !seatOf(war, p.id) && teamOf(war, p.id) < 0)
    .sort((a, b) => Number(tags.has(b.tag)) - Number(tags.has(a.tag)))
  const ask = (id: string) => {
    send({ t: 'warInvite', to: id })
    setSent((x) => [...x, id])
    blip('tap')
  }
  return (
    <>
      <p className="hint">They get a note and pick their side. Saying yes brings them straight to your pod.</p>
      {search}
      <ul className="near">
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

/** An invite on screen: join either side straight away, or say no. */
export function WarInvites() {
  const invites = useStore((s) => s.warInvites)
  const players = useStore((s) => s.players)
  const war = useStore((s) => s.war)
  const drop = (from: string) => set({ warInvites: get().warInvites.filter((a) => a.from !== from) })
  const join = (from: string, pod: number, side: number) => {
    drop(from)
    if (teamOf(get().war, get().myId) >= 0) return toast('Finish your match first.')
    set({ modal: null, phone: null, bag: false, emotes: false, typing: false })
    joinPod(pod, side)
    blip('good')
  }
  return invites.map((a) => {
    const l = war.lobbies[a.pod]
    if (!l) return null
    return (
      <div key={`w${a.from}`} className="panel war-invite" role="alertdialog" aria-label="Match invite">
        <p className="offer"><Icon n="rifle" size={30} /><span><b>{players[a.from]?.name ?? 'Someone'}</b> invites you to a {POD_NAMES[a.pod]} Gel Blaster match. Pick your team.</span></p>
        <div>
          {l.sides.map((ids, side) => (
            <button key={side} className="btn primary" style={{ background: TEAMS[side].color }} disabled={ids.length >= POD_SIZES[a.pod]} onClick={() => join(a.from, a.pod, side)}>
              {SIDE_NAMES[side]} <small>{ids.length}/{POD_SIZES[a.pod]}</small>
            </button>
          ))}
          <button className="btn" onClick={() => drop(a.from)}>No thanks</button>
        </div>
      </div>
    )
  })
}
