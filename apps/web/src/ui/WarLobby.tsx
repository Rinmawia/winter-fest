import { ARENA_MAPS, POD_NAMES, POD_SIZES, SIDE_NAMES, TEAMS, WAR, lobbyReady, seatOf } from '@winter-fest/shared'
import type React from 'react'
import { useState } from 'react'
import { send } from '../lib/net.ts'
import { leavePod, switchSide } from '../lib/pods.ts'
import { serverNow } from '../lib/runtime.ts'
import { set, useStore } from '../lib/store.ts'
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
  const title = l.startAt ? (left > 0 ? `Starting in ${left}s` : busy ? 'Next up, after the match in the arena' : 'Starting') : ready ? (host ? 'Ready when you are' : 'Waiting for the host to start') : `Needs a player on ${l.sides[0].length ? SIDE_NAMES[1] : SIDE_NAMES[0]}`
  const hostName = host ? 'You host' : `Hosted by ${players[l.host]?.name ?? 'a player'}`
  // The ring empties as the countdown runs out
  const frac = l.startAt ? Math.min(1, left / (WAR.startMs / 1000)) : 0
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
      <MapCards compact />
      <div className="wl-foot">
        {host && !l.startAt && <button className="btn primary" disabled={!ready} onClick={() => send({ t: 'warGo' })}>Start match</button>}
        <button className="btn" disabled={l.sides[1 - at.side].length >= n} onClick={switchSide}>Switch to {SIDE_NAMES[1 - at.side]}</button>
        <button className="btn" onClick={leavePod}>Leave pod</button>
      </div>
    </div>
  )
}
