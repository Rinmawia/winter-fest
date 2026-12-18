import { ARENA_MAPS, POD_NAMES, POD_SIZES, WAR, podCrew, podOf } from '@winter-fest/shared'
import type React from 'react'
import { useState } from 'react'
import { send } from '../lib/net.ts'
import { leavePod } from '../lib/pods.ts'
import { set, useStore } from '../lib/store.ts'
import { Icon } from './Icon.tsx'
import { mapThumb } from './mapThumbs.ts'

/** The three maps as picture cards. Players in line tap one to vote for it while the countdown runs. */
export function MapCards({ compact = false }: { compact?: boolean }) {
  const war = useStore((s) => s.war)
  const myId = useStore((s) => s.myId)
  const inLine = war.queue.includes(myId)
  const canVote = inLine && war.phase === 'wait'
  const mine = war.votes[myId]
  const count = ARENA_MAPS.map((_, i) => Object.values(war.votes).filter((v) => v === i).length)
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

/** While you wait for a match: the countdown, who hosts, your pod, the map vote, and the way out. */
export function WarLobby({ left }: { left: number }) {
  const war = useStore((s) => s.war)
  const myId = useStore((s) => s.myId)
  const players = useStore((s) => s.players)
  const [min, setMin] = useState(false)
  const host = war.host === myId
  const pod = podOf(war, myId)
  const crew = pod >= 0 ? podCrew(war, pod) : []
  const need = WAR.min - war.queue.length
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const title = war.phase === 'wait' ? (need > 0 ? `Waiting for ${need} more player${need === 1 ? '' : 's'}` : 'Match starting soon') : war.phase === 'play' ? 'A match is on' : 'Next match soon'
  const hostName = host ? 'You host' : `Hosted by ${players[war.host]?.name ?? 'a player'}`
  const canStart = host && war.phase === 'wait' && need <= 0 && left > WAR.quickMs / 1000
  // The ring empties as the countdown runs out
  const frac = war.phase === 'wait' ? Math.min(1, left / (WAR.waitMs / 1000)) : 0
  return (
    <div className={min ? 'war-lobby panel min' : 'war-lobby panel'} role="status">
      <div className="wl-head">
        <div className={war.phase === 'wait' ? 'wl-clock' : 'wl-clock idle'} style={{ '--k': frac } as React.CSSProperties} aria-label={war.phase === 'wait' ? `${left} seconds to go` : undefined}>
          <b>{war.phase === 'wait' ? left : war.phase === 'play' ? clock : '…'}</b>
          <small>{war.phase === 'wait' ? 'sec' : war.phase === 'play' ? 'left' : ''}</small>
        </div>
        <button className="wl-title" aria-expanded={!min} onClick={() => setMin(!min)} title={min ? 'Show the maps' : 'Make this smaller'}>
          <b>{title}</b>
          <small>Match {war.n || 1} · {war.queue.length} of {WAR.max} in line · {hostName}</small>
        </button>
        <button className="icon-btn wl-info" aria-label="How Gel Blaster War works" onClick={() => set({ modal: { k: 'war' } })}><Icon n="ticket" size={18} /></button>
      </div>
      {pod >= 0 && (
        <div className="wl-pod">
          <span>{POD_NAMES[pod]}</span>
          <i aria-hidden="true">{Array.from({ length: POD_SIZES[pod] }, (_, k) => <u key={k} className={k < crew.length ? 'on' : ''} />)}</i>
          <em>{crew.length >= POD_SIZES[pod] ? 'Pod full' : `${POD_SIZES[pod] - crew.length} seat${POD_SIZES[pod] - crew.length === 1 ? '' : 's'} left`}</em>
        </div>
      )}
      <MapCards compact />
      {war.phase !== 'wait' && <p className="wl-note">You are in line for the next match. Map voting opens when its countdown starts.</p>}
      <div className="wl-foot">
        {canStart && <button className="btn primary" onClick={() => send({ t: 'warGo' })}>Start now</button>}
        <button className="btn" onClick={leavePod}>{pod >= 0 ? 'Leave pod' : 'Leave the line'}</button>
      </div>
    </div>
  )
}
