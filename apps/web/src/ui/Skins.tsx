import { LEGENDS, type LegendId } from '@winter-fest/shared'
import { Icon } from './Icon.tsx'

/** Skins under tabs, so none of them is far down a long page. */
export function SkinTabs<T extends string>({ all, tab, pick, label }: { all: readonly (readonly [T, string])[]; tab: T; pick: (t: T) => void; label: string }) {
  return <div className="seg skin-tabs" role="tablist" aria-label={label}>{all.map(([t, name]) => <button key={t} role="tab" aria-selected={t === tab} onClick={() => pick(t)}>{name}</button>)}</div>
}
/** What a skin can do, one line each. */
export const SkinPowers = ({ id }: { id: LegendId }) => <ul className="skin-powers">{LEGENDS[id].powers.map((p) => <li key={p}><Icon n="wand" size={14} /><span>{p}</span></li>)}</ul>
