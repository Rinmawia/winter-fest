import { type AvatarLook, BUILDS, COLORS, HEIGHTS, NAME_MAX, SKINS, type Slot, cleanText, pieceKey, pieceOf, piecesOf, randomLook, unpaid, wearable } from '@winter-fest/shared'
import { useEffect, useRef, useState } from 'react'
import { saveCharacter } from '../lib/cookies.ts'
import { send } from '../lib/net.ts'
import { unlock } from '../lib/shop.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { Piece } from './Face.tsx'
import { Icon } from './Icon.tsx'
import { Model } from './Model.tsx'

type Part = Slot | 'skin' | 'build' | 'height'
const TABS: { name: string; parts: [Part, string][] }[] = [
  { name: 'Head', parts: [['face', 'Face'], ['hair', 'Hair'], ['eyes', 'Eye'], ['brows', 'Brows'], ['lips', 'Lips']] },
  { name: 'Body', parts: [['skin', 'Skin'], ['build', 'Build'], ['height', 'Height']] },
  { name: 'Clothing', parts: [['top', 'Tops'], ['outer', 'Jackets'], ['bottom', 'Bottoms'], ['legs', 'Socks'], ['shoes', 'Shoes']] },
  { name: 'Accessories', parts: [['hat', 'Hats'], ['glasses', 'Glasses'], ['neck', 'Neck'], ['ears', 'Ears'], ['bag', 'Bags'], ['back', 'Back']] },
]
const NAMES: Record<string, string> = { slim: 'Slim', regular: 'Regular', sturdy: 'Sturdy', short: 'Short', tall: 'Tall' }
const CLOSE: Part[] = ['face', 'hair', 'eyes', 'brows', 'lips', 'skin', 'hat', 'glasses', 'neck', 'ears']

/** Where to open: a piece somebody wants to try on. */
let start: string | null = null
export function tryOn(key: string) {
  const p = pieceOf(key)
  if (!p) return
  start = p.slot
  set((s) => ({ draft: { ...s.draft, look: { ...s.draft.look, [p.slot]: p.id } }, editing: true, modal: null, phone: null }))
}

export function Editor() {
  const { name, look } = useStore((s) => s.draft)
  const owned = useStore((s) => s.owned)
  const inside = useStore((s) => s.phase === 'play')
  const [part, setPart] = useState<Part>((start as Part) ?? 'face')
  const [naming, setNaming] = useState(false)
  const tab = TABS.find((t) => t.parts.some(([p]) => p === part))!
  const put = (v: Partial<AvatarLook>) => set({ draft: { name, look: { ...look, ...v } } })
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { start = null }, [])
  useEffect(() => { list.current?.scrollTo(0, 0) }, [part])

  const trying = unpaid(look, owned)
  const done = () => {
    const was = get().me
    const me = { name: cleanText(name, NAME_MAX) || was?.name || '', look: wearable(look, owned) }
    if (trying.length) toast(trying.length === 1 ? `${pieceOf(trying[0])!.piece.name} went back to the shop` : 'Pieces you have not bought went back to the shop')
    saveCharacter(me)
    set({ draft: me, editing: false, ...(inside && { me }) })
    if (inside) send({ t: 'look', name: me.name, look: me.look })
  }
  const slot = part !== 'skin' && part !== 'build' && part !== 'height' ? part : null
  const now = slot && look[slot]
  const piece = slot && now ? piecesOf(slot)[now] : null
  const buying = slot && now && piece?.price && !owned.includes(pieceKey(slot, now)) ? pieceKey(slot, now) : null
  return (
    <div className="editor" role="dialog" aria-label="Edit avatar">
      <div className="model"><Model look={look} on={CLOSE.includes(part) ? 'head' : part === 'shoes' || part === 'legs' ? 'legs' : 'all'} /></div>
      <button className="orb save" aria-label="Save and go back" onClick={done}><Icon n="back" /></button>
      <div className="editor-top">
        <button className="orb" aria-label="Surprise me" title="Surprise me" onClick={() => put(randomLook())}><Icon n="dice" /></button>
        <button className="orb" aria-label="Change name" title="Change name" aria-pressed={naming} onClick={() => setNaming(!naming)}><Icon n="pencil" /></button>
      </div>
      {naming && <form className="naming" onSubmit={(e) => { e.preventDefault(); setNaming(false) }}><input autoFocus value={name} maxLength={NAME_MAX} placeholder="Enter name" aria-label="Your name" onChange={(e) => set({ draft: { name: e.target.value, look } })} /><button className="btn primary">OK</button></form>}
      <div className="closet">
        <div className="closet-tabs" role="tablist">{TABS.map((t) => <button key={t.name} role="tab" aria-selected={t === tab} onClick={() => setPart(t.parts[0][0])}>{t.name}</button>)}</div>
        <div className="closet-body">
          <nav className="rail" aria-label={tab.name}>
            {tab.parts.map(([p, label]) => (
              <button key={p} aria-pressed={p === part} onClick={() => setPart(p)}>
                <i>{p === 'skin' ? <b style={{ background: look.skin }} /> : p === 'build' || p === 'height' ? <Icon n="user" /> : look[p] === 'none' && p !== 'hair' ? <Icon n="hanger" size={18} /> : <Piece slot={p} id={look[p]} look={look} />}</i>{label}
              </button>
            ))}
          </nav>
          <div className="closet-list" ref={list}>
            {part === 'skin' && <div className="tiles plain">{SKINS.map((c, i) => <button key={c} aria-label={`Skin ${i + 1}`} aria-pressed={c === look.skin} onClick={() => put({ skin: c })}><b style={{ background: c }} /></button>)}</div>}
            {(part === 'build' || part === 'height') && <div className="tiles words">{(part === 'build' ? BUILDS : HEIGHTS).map((v) => <button key={v} aria-pressed={look[part] === v} onClick={() => put({ [part]: v })}>{NAMES[v]}</button>)}</div>}
            {slot && COLORS[slot] && (now !== 'none' || slot === 'hair') && <div className="shades">{COLORS[slot].map((c, i) => <button key={c} style={{ background: c }} aria-label={`Color ${i + 1}`} aria-pressed={c === look.colors[slot]} onClick={() => put({ colors: { ...look.colors, [slot]: c } })} />)}</div>}
            {slot && (
              <div className="tiles">
                {Object.entries(piecesOf(slot)).map(([id, p]) => (
                  <button key={id} aria-pressed={now === id} aria-label={p.price && !owned.includes(pieceKey(slot, id)) ? `${p.name}, ${p.price} coins` : p.name} title={p.name} onClick={() => put({ [slot]: id })}>
                    {id === 'none' && slot !== 'hair' ? <Icon n="close" size={26} /> : <Piece slot={slot} id={id} look={look} />}
                    {p.price && <em>{owned.includes(pieceKey(slot, id)) ? <Icon n="check" size={13} /> : <><Icon n="coin" size={13} />{p.price}</>}</em>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {buying && (
          <div className="try">
            <p><b>{piece!.name}</b><small>{piece!.tag}</small></p>
            {inside ? <button className="btn primary" onClick={() => unlock(buying)}><Icon n="coin" size={18} />{piece!.price}</button> : <small>Buy it once you are inside</small>}
          </div>
        )}
      </div>
    </div>
  )
}
