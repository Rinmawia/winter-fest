import { RIVER, TLANG, AREAS, HEAT, PLACES, RN, RN_WEST, CARNIVAL, PARK, BACKYARD, FEST, type Rect, areaAt } from '@winter-fest/shared'
import { useState } from 'react'

export const num = (n: number) => n.toLocaleString('en-IN')
export const many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`
export const when = (ts: number) => new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
/** The server counts days in India from 1970. */
export const dayName = (day: number) => new Date(day * 86_400_000).toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
export const percent = (part: number, all: number) => (all ? `${Math.round((part / all) * 100)}%` : '–')
/** Time in words short enough for a tile. */
export const spell = (ms: number) => {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const m = Math.round(s / 60)
  return m < 60 ? `${m} min` : m < 6000 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${num(Math.round(m / 60))} h`
}

export interface Bar { key: number; name: string; parts: number[]; tip: string; tick: boolean }
/** Stacked bars. Hovering, tapping or tabbing to one says what it is on the line above. */
export function Bars({ bars, label }: { bars: Bar[]; label: string }) {
  const [at, setAt] = useState<number | null>(null)
  const total = (b: Bar) => b.parts.reduce((a, n) => a + n, 0)
  const top = Math.max(1, ...bars.map(total))
  const best = bars.reduce((a, b) => (total(b) > total(a) ? b : a), bars[0])
  const said = bars.find((b) => b.key === at)
  return (
    <figure className="bars" onPointerLeave={() => setAt(null)}>
      <figcaption>{said?.tip ?? (total(best) ? `Most: ${best.tip}` : 'Nothing in these days.')}</figcaption>
      <div role="group" aria-label={label}>{bars.map((b) => (
        <button type="button" key={b.key} aria-label={b.tip} className={b.key === at ? 'at' : undefined} onPointerEnter={() => setAt(b.key)} onFocus={() => setAt(b.key)} onBlur={() => setAt(null)} onClick={() => setAt(b.key)}>
          <span>{b.parts.map((n, i) => n > 0 && <i key={i} className={`s${i}`} style={{ height: `${(n / top) * 100}%` }} />)}</span>
          <small>{b.tick && b.name}</small>
        </button>
      ))}</div>
    </figure>
  )
}

/** A list from most to least, each with a bar behind its number. `of` is what a full bar stands for; the biggest one if left out. */
export function Ranks({ rows, none = 'Nothing in these days.' }: { rows: { key: string; name: string; n: number; says: string; more?: string }[]; none?: string }) {
  const top = Math.max(1, ...rows.map((r) => r.n))
  if (!rows.length) return <p className="small">{none}</p>
  return <ul className="ranks">{rows.map((r) => <li key={r.key}><span>{r.name}</span><b>{r.says}</b><i aria-hidden="true"><i style={{ width: `${(r.n / top) * 100}%` }} /></i>{r.more && <small>{r.more}</small>}</li>)}</ul>
}

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Each hour of the week as a square, brighter when more people are inside. Monday comes first. */
export function Week({ rows }: { rows: number[][] }) {
  const [at, setAt] = useState<[number, number] | null>(null)
  const top = Math.max(0.1, ...rows.flat())
  const says = (d: number, h: number) => `${WEEK[d]}, ${hourName(h)} to ${hourName((h + 1) % 24)}: ${rows[d][h] < 0 ? 'not counted yet' : `${rows[d][h].toLocaleString('en-IN')} people on average`}`
  const best = rows.flatMap((r, d) => r.map((n, h) => [n, d, h] as const)).reduce((a, b) => (b[0] > a[0] ? b : a))
  return (
    <figure className="week" onPointerLeave={() => setAt(null)}>
      <figcaption>{at ? says(...at) : best[0] > 0 ? `Busiest: ${says(best[1], best[2])}` : 'Nobody inside in these days.'}</figcaption>
      <div role="img" aria-label={best[0] > 0 ? `Busiest: ${says(best[1], best[2])}` : 'No numbers yet'}>{[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <div key={d}><small>{WEEK[d].slice(0, 3)}</small>{rows[d].map((n, h) => <i key={h} className={at?.[0] === d && at[1] === h ? 'at' : undefined} style={n > 0 ? { background: `color-mix(in oklab, #9dc8f7 ${18 + 82 * (n / top)}%, transparent)` } : undefined} onPointerEnter={() => setAt([d, h])} onPointerDown={() => setAt([d, h])} />)}</div>
      ))}<div><small />{[0, 6, 12, 18].map((h) => <small key={h} className="tick">{hourName(h)}</small>)}</div></div>
    </figure>
  )
}

const NAMED = [['Stage', PLACES.stage], ['Arcade', PLACES.arcade], ['Photos', PLACES.photo], ['Park', { x: -81, z: 20 }], ['Carnival', { x: -130, z: 38 }], ['Ramhlun North', { x: -20, z: -36 }], ['Cosmos garden', { x: 12, z: -13 }], ['Sakawrhmuituai Tlang', { x: -88, z: 178 }]] as const
const LAND: Rect[] = [RN, RN_WEST, CARNIVAL, PARK, BACKYARD, FEST, TLANG, RIVER]
/** The fest from above, brighter where people spent more time. The stage is at the top of the fest ground. */
export function HeatMap({ cells }: { cells: [number, number][] }) {
  const [at, setAt] = useState<number | null>(null)
  const { size, x0, z0, cols, rows } = HEAT
  const by = new Map(cells)
  const all = cells.reduce((a, [, ms]) => a + ms, 0)
  const top = Math.max(1, ...by.values())
  const spot = (c: number) => ({ x: x0 + (c % cols) * size, z: z0 + Math.floor(c / cols) * size })
  const says = (c: number) => { const p = spot(c); return `${AREAS[areaAt(p.x + size / 2, 0, p.z + size / 2)]}: ${spell(by.get(c) ?? 0)}, ${percent(by.get(c) ?? 0, all)} of all time here` }
  const best = cells.reduce<[number, number] | null>((a, b) => (!a || b[1] > a[1] ? b : a), null)
  const find = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    const c = Math.floor(((e.clientX - b.left) / b.width) * cols)
    const r = Math.floor(((e.clientY - b.top) / b.height) * rows)
    setAt(c >= 0 && r >= 0 && c < cols && r < rows ? r * cols + c : null)
  }
  return (
    <figure className="heat">
      <figcaption>{at !== null ? says(at) : best ? `Most time: ${says(best[0])}` : 'Nothing in these days.'}</figcaption>
      <svg viewBox={`${x0} ${z0} ${cols * size} ${rows * size}`} role="img" aria-label={best ? `Map of the fest. Most time: ${says(best[0])}` : 'Map of the fest'} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)}>
        {LAND.map((r) => <rect key={`${r.x0} ${r.z0}`} className="land" x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} />)}
        {/* The square root keeps quiet corners visible next to the busiest spot */}
        {cells.map(([c, ms]) => { const p = spot(c); return <rect key={c} className={c === at ? 'cell at' : 'cell'} x={p.x + 0.2} y={p.z + 0.2} width={size - 0.4} height={size - 0.4} fillOpacity={0.12 + 0.88 * Math.sqrt(ms / top)} /> })}
        {NAMED.map(([name, p]) => <text key={name} x={p.x} y={p.z}>{name}</text>)}
      </svg>
    </figure>
  )
}
