import type { PlayerInfo } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { tagOf, useDm } from '../lib/dm.ts'
import { ents, me } from '../lib/runtime.ts'
import { get, useStore } from '../lib/store.ts'

const MOST = 40
/** People you talked to in private come first, then whoever stands closest. */
function find(q: string): PlayerInfo[] {
  const s = get()
  const want = q.trim().toLowerCase()
  const last = new Map<string, number>()
  for (const c of useDm.getState().chats) if (c.last) last.set(c.tag, c.last.id)
  const far = (id: string) => {
    const e = ents.get(id)
    return e ? Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) : Infinity
  }
  return Object.values(s.players)
    .filter((p) => p.id !== s.myId && (!want || p.name.toLowerCase().includes(want)))
    .map((p) => ({ p, talk: last.get(tagOf(p)) ?? 0, far: far(p.id) }))
    .sort((a, b) => b.talk - a.talk || a.far - b.far)
    .slice(0, MOST).map((x) => x.p)
}
/** A short list of people out of everyone here, refreshed every few seconds instead of on every change. */
export function usePeople() {
  const [q, setQ] = useState('')
  const [list, setList] = useState(() => find(''))
  const online = useStore((s) => s.online)
  useEffect(() => {
    setList(find(q))
    // Later refreshes keep everyone where they already are, so the list doesn't jump
    // around while you pick: people who left drop out, newcomers join at the end.
    const t = setInterval(() => setList((was) => {
      const now = find(q)
      const ids = new Set(now.map((p) => p.id))
      const kept = was.filter((p) => ids.has(p.id)).map((p) => now.find((x) => x.id === p.id)!)
      const have = new Set(kept.map((p) => p.id))
      const next = [...kept, ...now.filter((p) => !have.has(p.id))].slice(0, MOST)
      return next.length === was.length && next.every((p, i) => p === was[i]) ? was : next
    }), 3000)
    return () => clearInterval(t)
  }, [q])
  return { q, list, search: online > 8 || q ? <input className="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${online - 1} people`} aria-label="Search people" /> : null }
}
