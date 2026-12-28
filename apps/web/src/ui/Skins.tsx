import { LEGENDS, type LegendId, legendKey } from '@winter-fest/shared'
import { set } from '../lib/store.ts'
import { Icon } from './Icon.tsx'

/** Skins under tabs, so none of them is far down a long page. */
export function SkinTabs<T extends string>({ all, tab, pick, label }: { all: readonly (readonly [T, string])[]; tab: T; pick: (t: T) => void; label: string }) {
  return <div className="seg skin-tabs" role="tablist" aria-label={label}>{all.map(([t, name]) => <button key={t} role="tab" aria-selected={t === tab} onClick={() => pick(t)}>{name}</button>)}</div>
}
/** Buys this skin for somebody else, also when you have it yourself. Without `to` you pick the person next. */
export const GiftSkinButton = ({ id, to, label = 'Gift' }: { id: LegendId; to?: string; label?: string }) => (
  <button className="btn" aria-label={`Buy ${LEGENDS[id].name} as a gift, ${LEGENDS[id].price} coins`} onClick={() => set({ modal: { k: 'gift', key: legendKey(id), buy: true, to } })}><Icon n="give" size={16} />{label}</button>
)
/** What a skin can do, one line each. */
export const SkinPowers = ({ id }: { id: LegendId }) => <ul className="skin-powers">{LEGENDS[id].powers.map((p) => <li key={p}><Icon n="wand" size={14} /><span>{p}</span></li>)}</ul>
