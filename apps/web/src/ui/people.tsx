import type { PlayerInfo } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { ents, me } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'

const MOST = 40
/** People you talked to in private come first, then whoever stands closest. */
function find(q: string): PlayerInfo[] {
  const s = get()
  const want = q.trim().toLowerCase()
  const last = new Map<string, number>()
  for (const l of s.lines) if (l.to) last.set(l.id === s.myId ? l.to : l.id, l.key)
  const far = (id: string) => {
    const e = ents.get(id)
    return e ? Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) : Infinity
  }
  return Object.values(s.players)
    .filter((p) => p.id !== s.myId && (!want || p.name.toLowerCase().includes(want)))
    .map((p) => ({ p, talk: last.get(p.id) ?? 0, far: far(p.id) }))
    .sort((a, b) => b.talk - a.talk || a.far - b.far)
    .slice(0, MOST).map((x) => x.p)
}
/** A short list of people out of everyone here, refreshed every few seconds instead of on every change. */
export function usePeople() {
  const [q, setQ] = useState('')
  const [list, setList] = useState(() => find(''))
  const online = useStore((s) => s.online)
  const talks = useStore((s) => s.lines.findLast((l) => l.to)?.key)
  const few = online <= MOST ? online : 0
  useEffect(() => {
    setList(find(q))
    const t = setInterval(() => setList(find(q)), 3000)
    return () => clearInterval(t)
  }, [q, few, talks])
  return { list, search: online > 8 || q ? <input className="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${online - 1} people`} aria-label="Search people" /> : null }
}
