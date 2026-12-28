import { type AvatarLook, LEGENDS, LEGEND_IDS, LEGENDS_BY_PRICE, legendKey, legendOf, nameOf, BODY_STEPS, OUTFIT_SLOTS, COLORS, HEADS, type HeadShape, NAME_MAX, OTB_SKINS, OUTFIT, READY_MADE, dressIn, priceOf, SKINS, type Slot, cleanText, packLook, pieceKey, pieceOf, piecesOf, randomLook, sanitizeLook, MALE_LOOK, unpaid, wearable } from '@winter-fest/shared'
import { GiftSkinButton, SkinPowers, SkinTabs } from './Skins.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { blip } from '../lib/audio.ts'
import { getToken, loadLocal, saveCharacter, saveLocal } from '../lib/cookies.ts'
import { saveOutfit } from '../lib/fun.ts'
import { send } from '../lib/net.ts'
import { unlock, unlockAll } from '../lib/shop.ts'
import { get, set, toast, useStore } from '../lib/store.ts'
import { Face, Figure, Piece } from './Face.tsx'
import { Icon } from './Icon.tsx'
import { Model } from './Model.tsx'
import { CustomButton, Picker, ShadeBar, Shades, useSideways } from './Shades.tsx'

type Part = Slot | 'skin' | 'shape' | 'size' | 'saved' | 'ready' | 'skins'
const TABS: { name: string; parts: [Part, string][] }[] = [
  { name: 'Head', parts: [['face', 'Face'], ['hair', 'Hair'], ['beard', 'Beard'], ['eyes', 'Eye'], ['brows', 'Brows'], ['lips', 'Lips']] },
  { name: 'Body', parts: [['skin', 'Skin'], ['shape', 'Head shape'], ['size', 'Body and size']] },
  { name: 'Outfits', parts: [['ready', 'Ready-made'], ['saved', 'Saved looks']] },
  { name: 'Clothes', parts: [['top', 'Tops'], ['outer', 'Jackets'], ['bottom', 'Bottoms'], ['legs', 'Socks'], ['shoes', 'Shoes']] },
  { name: 'Accessories', parts: [['hat', 'Hats'], ['glasses', 'Glasses'], ['neck', 'Neck'], ['ears', 'Ears'], ['hands', 'Hands'], ['bag', 'Bags'], ['back', 'Back']] },
  { name: 'Skins', parts: [['skins', 'Skins']] },
]
const SIZES: ['tall' | 'wide' | 'headSize' | 'feet', string, string[]][] = [
  ['tall', 'Height', ['Tiny', 'Short', 'Average', 'Tall', 'Towering']],
  ['wide', 'Build', ['Very thin', 'Slim', 'Average', 'Broad', 'Round']],
  ['headSize', 'Head size', ['Small', 'Neat', 'Average', 'Big', 'Huge']],
  ['feet', 'Shoe size', ['Tiny', 'Small', 'Average', 'Big', 'Clown']],
]
const SHAPES: Record<HeadShape, string> = { oval: 'Oval', round: 'Round', square: 'Square' }
const CLOSE: Part[] = ['face', 'hair', 'beard', 'eyes', 'brows', 'lips', 'skin', 'shape', 'hat', 'glasses', 'neck', 'ears']

/** How each legend looks in the pictures of the shop and the closet. */
export const LEGEND_LOOKS = Object.fromEntries(LEGEND_IDS.map((legend) => [legend, sanitizeLook({ ...MALE_LOOK, beard: 'none', legend })])) as Record<(typeof LEGEND_IDS)[number], AvatarLook>

/** Where to open: a piece somebody wants to try on. */
let start: string | null = null
/** The O key: straight to the saved looks in the Avatar app. */
export function openOutfits() {
  start = 'saved'
  set({ editing: true, phone: null, modal: null })
}
export function tryOn(key: string) {
  const legend = legendOf(key)
  if (legend) {
    start = 'skins'
    set((s) => ({ draft: { ...s.draft, look: { ...s.draft.look, legend } }, editing: true, modal: null, phone: null }))
    return
  }
  const p = pieceOf(key)
  if (!p) return
  start = p.slot
  // A legend covers everything, so it comes off to show the piece
  set((s) => ({ draft: { ...s.draft, look: { ...s.draft.look, legend: undefined, [p.slot]: p.id } }, editing: true, modal: null, phone: null }))
}

export function Editor() {
  const { name, look } = useStore((s) => s.draft)
  const owned = useStore((s) => s.owned)
  const inside = useStore((s) => s.phase === 'play')
  const [skinBackupKey] = useState(() => `skin-outfit-${getToken()}`)
  const [skinBackup, setSkinBackup] = useState<AvatarLook | null>(() => loadLocal<AvatarLook | null>(skinBackupKey, null))
  const [restoringSkin, setRestoringSkin] = useState(false)
  const [part, setPart] = useState<Part>((start as Part) ?? 'face')
  const [naming, setNaming] = useState(false)
  const [skinTab, setSkinTab] = useState<'mizo' | 'otb'>('mizo')
  const tab = TABS.find((t) => t.parts.some(([p]) => p === part))!
  const [picking, setPicking] = useState(false)
  // From the store, not from this render: the color picker reports a moment later
  const put = (v: Partial<AvatarLook>) => set((s) => ({ draft: { ...s.draft, look: { ...s.draft.look, ...v } } }))
  const dye = (s: Slot, c: string) => put({ colors: { ...get().draft.look.colors, [s]: c } })
  // The little pictures wait until a drag in the picker rests, the avatar itself follows along
  const calm = useSettled(look, picking ? 200 : 0)
  const tabs = useRef<HTMLDivElement>(null)
  const grabTabs = useSideways(tabs)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { start = null }, [])
  useEffect(() => { list.current?.scrollTo(0, 0); setPicking(false) }, [part])

  const trying = unpaid(look, owned)
  const done = () => {
    const was = get().me
    const me = { name: cleanText(name, NAME_MAX) || was?.name || '', look: wearable(look, owned) }
    if (trying.length) toast(trying.length === 1 ? `${nameOf(trying[0])} went back to the shop` : 'Pieces you have not bought went back to the shop')
    saveCharacter(me)
    if (restoringSkin) { saveLocal(skinBackupKey, null); setSkinBackup(null); setRestoringSkin(false) }
    set({ draft: me, editing: false, ...(inside && { me }) })
    if (inside) send({ t: 'look', name: me.name, look: me.look })
  }
  const slot = part !== 'skin' && part !== 'shape' && part !== 'size' && part !== 'saved' && part !== 'ready' && part !== 'skins' ? part : null
  const now = slot && look[slot]
  const piece = slot && now ? piecesOf(slot)[now] : null
  const buying = slot && now && piece?.price && !owned.includes(pieceKey(slot, now)) ? pieceKey(slot, now) : null
  const legend = look.legend
  const askLegend = part === 'skins' && legend && !owned.includes(legendKey(legend)) ? legend : null
  return (
    <div className="editor" role="dialog" aria-label="Edit avatar">
      <div className="model"><Model look={look} on={CLOSE.includes(part) ? 'head' : part === 'shoes' || part === 'legs' ? 'legs' : 'all'} /></div>
      <button className="orb save" aria-label="Save and go back" onClick={done}><Icon n="back" /></button>
      <div className="editor-top">
        <button className="orb" aria-label="Surprise me" title="Surprise me" onClick={() => put({ ...randomLook(Math.random, useStore.getState().gender), legend: undefined })}><Icon n="dice" /></button>
        <button className="orb" aria-label="Change name" title="Change name" aria-pressed={naming} onClick={() => setNaming(!naming)}><Icon n="pencil" /></button>
      </div>
      {naming && <form className="naming" onSubmit={(e) => { e.preventDefault(); setNaming(false) }}><input autoFocus value={name} maxLength={NAME_MAX} placeholder="Enter name" aria-label="Your name" onChange={(e) => set({ draft: { name: e.target.value, look } })} /><button className="btn primary">OK</button></form>}
      <div className="closet">
        <div className="closet-tabs" role="tablist" ref={tabs} {...grabTabs}>{TABS.map((t) => <button key={t.name} role="tab" aria-selected={t === tab} onClick={() => setPart(t.parts[0][0])}>{t.name}</button>)}</div>
        <div className="closet-body">
          <nav className="rail" aria-label={tab.name}>
            {tab.parts.map(([p, label]) => (
              <button key={p} aria-pressed={p === part} onClick={() => setPart(p)}>
                <i>{p === 'saved' || p === 'ready' || p === 'skins' ? <Icon n="hanger" /> : p === 'skin' ? <b style={{ background: look.skin }} /> : p === 'shape' ? <Icon n="smile" /> : p === 'size' ? <Icon n="user" /> : look[p] === 'none' && p !== 'hair' ? <Icon n="hanger" size={18} /> : <Piece slot={p} id={look[p]} look={calm} />}</i>{label}
              </button>
            ))}
          </nav>
          <div className="closet-list" ref={list}>
            {legend && part !== 'skins' && part !== 'saved' && part !== 'ready' && <p className="hint legend-on">{LEGENDS[legend].name} covers your own look. <button className="btn" onClick={() => put({ legend: undefined })}>Take off</button></p>}
            {part === 'skin' && picking && <ShadeBar><Picker value={look.skin} onPick={(c) => put({ skin: c })} close={() => setPicking(false)} /></ShadeBar>}
            {part === 'skin' && <div className="tiles plain">{SKINS.map((c, i) => <button key={c} aria-label={`Skin ${i + 1}`} aria-pressed={c === look.skin} onClick={() => put({ skin: c })}><b style={{ background: c }} /></button>)}<CustomButton list={SKINS} value={look.skin} picking={picking} setPicking={setPicking} /></div>}
            {part === 'shape' && <div className="tiles words">{HEADS.map((v) => <button key={v} aria-pressed={look.head === v} onClick={() => put({ head: v })}><i className={`head-${v}`} />{SHAPES[v]}</button>)}</div>}
            {part === 'size' && (
              <div className="sliders">
                {SIZES.map(([k, label, words]) => (
                  <label key={k} className="field"><span>{label} <small>{words[Math.min(4, Math.floor(look[k] / 4.01))]}</small></span><input type="range" min={0} max={BODY_STEPS} value={look[k]} onChange={(e) => put({ [k]: Number(e.target.value) })} /></label>
                ))}
                <button className="btn" onClick={() => put({ tall: 10, wide: 10, headSize: 10, feet: 10 })}>Reset</button>
              </div>
            )}
            {part === 'saved' && <Saved look={look} put={(l) => set({ draft: { name, look: l } })} />}
            {part === 'ready' && <ReadyMade look={look} owned={owned} put={put} />}
            {part === 'skins' && (
              <div className="skin-picker">
                <SkinTabs label="Kinds of skins" all={[['mizo', 'Mizo legends'], ['otb', 'OTB members']]} tab={skinTab} pick={setSkinTab} />
                {skinTab === 'mizo' && <>
                  <p className="hint">A whole costume over your own look. Take it off and everything is as you left it.</p>
                  {legend && (
                    <div className="skin-card">
                      <p><b>{LEGENDS[legend].name}</b><small>{LEGENDS[legend].tag}</small></p>
                      <button className="btn" onClick={() => { put({ legend: undefined }); blip('tap') }}>Take off</button>
                      <SkinPowers id={legend} />
                    </div>
                  )}
                  <ul className="skin-grid legends">
                    {LEGENDS_BY_PRICE.map((id) => <li key={id}>
                      <button className="show" aria-pressed={legend === id} aria-label={`Try on ${LEGENDS[id].name}`} onClick={() => { put({ legend: id }); blip('tap') }}><Figure look={LEGEND_LOOKS[id]} /></button>
                      <b>{LEGENDS[id].name}</b>
                      <em>{owned.includes(legendKey(id)) ? <><Icon n="check" size={13} />Yours</> : <><Icon n="coin" size={13} />{LEGENDS[id].price}</>}</em>
                      {inside && <GiftSkinButton id={id} />}
                    </li>)}
                  </ul>
                </>}
                {skinTab === 'otb' && <>
                <p className="hint">Become an OTB member. Your full avatar, including clothes and accessories, will change. Your current outfit is saved first and can be restored here.</p>
                {skinBackup && <button className="btn" onClick={() => { put(skinBackup); setRestoringSkin(true); blip('tap') }}>Restore my saved outfit</button>}
                <ul className="skin-grid">
                  {OTB_SKINS.map((skin) => {
                    const wearing = packLook(look) === packLook(skin.look)
                    return <li key={skin.name}>
                      <Face name={skin.name} look={skin.look} size={76} />
                      <b>{skin.name}</b>
                      <button className={wearing ? 'btn' : 'btn primary'} disabled={wearing} onClick={() => {
                        if (!skinBackup) { saveLocal(skinBackupKey, look); setSkinBackup(look) }
                        setRestoringSkin(false)
                        put(skin.look)
                        blip('good')
                      }}>{wearing ? 'Wearing' : 'Wear skin'}</button>
                    </li>
                  })}
                </ul>
                </>}
              </div>
            )}
            {slot && COLORS[slot] && (now !== 'none' || slot === 'hair') && <Shades key={slot} list={COLORS[slot]} value={look.colors[slot] ?? COLORS[slot][0]} picking={picking} setPicking={setPicking} onPick={(c) => dye(slot, c)} />}
            {slot && (
              <div className="tiles">
                {Object.entries(piecesOf(slot)).map(([id, p]) => (
                  <button key={id} aria-pressed={now === id} aria-label={p.price && !owned.includes(pieceKey(slot, id)) ? `${p.name}, ${p.price} coins` : p.name} title={p.name} onClick={() => put({ [slot]: id })}>
                    {id === 'none' && slot !== 'hair' ? <Icon n="close" size={26} /> : <Piece slot={slot} id={id} look={calm} />}
                    {p.price && <em>{owned.includes(pieceKey(slot, id)) ? <Icon n="check" size={13} /> : <><Icon n="coin" size={13} />{p.price}</>}</em>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {askLegend && (
          <div className="try">
            <p><b>{LEGENDS[askLegend].name}</b><small>{LEGENDS[askLegend].about}</small></p>
            {inside ? <button className="btn primary" onClick={() => unlock(legendKey(askLegend))}><Icon n="coin" size={18} />{LEGENDS[askLegend].price}</button> : <small>Buy it once you are inside</small>}
          </div>
        )}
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

/** Whole outfits, tried on in one tap. Your face, hair and body stay as they are. */
function ReadyMade({ look, owned, put }: { look: AvatarLook; owned: string[]; put: (l: AvatarLook) => void }) {
  const inside = useStore((s) => s.phase === 'play')
  const [buying, setBuying] = useState(false)
  const [sure, setSure] = useState('')
  // Drawn on the face and hair of now, so they are only made again when those change
  const { skin, head, hair, face } = look
  const sets = useMemo(() => READY_MADE.map((r) => ({ ...r, look: dressIn({ ...get().draft.look, tall: 10, wide: 10 }, r) })), [skin, head, hair, face])
  const missing = unpaid({ ...look, legend: undefined }, owned)
  const total = missing.reduce((n, k) => n + (priceOf(k) ?? 0), 0)
  useEffect(() => { if (!missing.length) setBuying(false) }, [missing.length])
  useEffect(() => {
    if (!buying) return
    const t = setTimeout(() => setBuying(false), 8000 + Math.max(0, missing.length - 4) * 2100)
    return () => clearTimeout(t)
  }, [buying])
  const buyAll = () => {
    if (get().coins < total) { toast(`You need ${(total - get().coins).toLocaleString('en-IN')} more coins for all of it.`); return }
    // A second tap spends the coins, and only for the outfit that was asked about
    if (sure !== missing.join()) return setSure(missing.join())
    setSure('')
    setBuying(true)
    unlockAll(missing)
  }
  return (
    <div className="skin-picker">
      <p className="hint">Tap one to try it on. Your face, hair and body stay the same, and you can change any piece or color afterwards.</p>
      <ul className="skin-grid legends">
        {sets.map((r) => {
          const on = OUTFIT.every((s) => look[s] === r.look[s])
          const price = unpaid(r.look, owned).reduce((n, k) => n + (priceOf(k) ?? 0), 0)
          return <li key={r.name}>
            <button className="show" aria-pressed={on && !look.legend} aria-label={`Try on ${r.name}`} onClick={() => { put({ ...dressIn(look, r), legend: undefined }); blip('tap') }}><Figure look={r.look} /></button>
            <b>{r.name}</b>
            <em>{price ? <><Icon n="coin" size={13} />{price.toLocaleString('en-IN')}</> : 'Free to wear'}</em>
          </li>
        })}
      </ul>
      {missing.length > 0 && !look.legend && (
        <div className="try">
          <p><b>{missing.length === 1 ? nameOf(missing[0]) : `${missing.length} pieces to buy`}</b><small>{missing.length === 1 ? 'The only piece here that is not yours yet' : missing.map(nameOf).join(', ')}</small></p>
          {inside ? <button className="btn primary" disabled={buying} onClick={buyAll}>{buying ? 'Buying…' : <><Icon n="coin" size={18} />{sure === missing.join() ? `Buy for ${total.toLocaleString('en-IN')}?` : total.toLocaleString('en-IN')}</>}</button> : <small>Buy them once you are inside</small>}
        </div>
      )}
    </div>
  )
}

/** The value as it was `ms` ago, once it has stopped changing. */
function useSettled<T>(v: T, ms: number): T {
  const [slow, setSlow] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setSlow(v), ms)
    return () => clearTimeout(t)
  }, [v, ms])
  return ms ? slow : v
}

/** Looks kept with the account. Wearing one puts it on the model here, and Save and go back puts it on for real. */
function Saved({ look, put }: { look: AvatarLook; put: (l: AvatarLook) => void }) {
  const account = useStore((s) => s.account)
  const outfits = useStore((s) => s.outfits)
  const inside = useStore((s) => s.phase === 'play')
  const [label, setLabel] = useState('')
  const [sure, setSure] = useState(-1)
  if (!inside) return <p className="hint">Saved looks are kept with your ID. Step inside the fest to save and switch between them.</p>
  if (!account) return <div className="saved"><p className="hint">Create an ID to keep up to {OUTFIT_SLOTS} looks and switch between them in one tap.</p><button className="btn primary" onClick={() => set({ editing: false, modal: { k: 'account', why: 'Create an ID to save outfits.' } })}>Create ID or sign in</button></div>
  const free = Array.from({ length: OUTFIT_SLOTS }, (_, i) => i).find((i) => !outfits.some((o) => o.slot === i))
  const save = (slot: number, n: string) => { saveOutfit(slot, n.trim() || `Look ${slot + 1}`, look); setLabel(''); setSure(-1); toast('Look saved') }
  return (
    <div className="saved">
      {free !== undefined ? (
        <form className="save-row" onSubmit={(e) => { e.preventDefault(); save(free, label) }}>
          <input value={label} maxLength={24} placeholder="Name this look" onChange={(e) => setLabel(e.target.value)} aria-label="Look name" />
          <button className="btn primary" type="submit"><Icon n="save" size={18} />Save</button>
        </form>
      ) : <p className="hint">All {OUTFIT_SLOTS} slots are full. Replace one below.</p>}
      <ul className="outfit-grid">
        {[...outfits].sort((a, b) => a.slot - b.slot).map((o) => (
          <li key={o.slot}>
            <button className="show" onClick={() => { put(o.look); blip('tap') }} aria-label={`Wear ${o.name}`}><Face name={o.name} look={o.look} size={64} /></button>
            <b>{o.name}</b>
            <span className="two">
              <button className={sure === o.slot ? 'btn primary' : 'btn'} onClick={() => (sure === o.slot ? save(o.slot, o.name) : setSure(o.slot))}>{sure === o.slot ? 'Sure?' : 'Replace'}</button>
              <button className="icon-btn" aria-label={`Delete ${o.name}`} onClick={() => send({ t: 'unoutfit', slot: o.slot })}><Icon n="close" size={16} /></button>
            </span>
          </li>
        ))}
        {Array.from({ length: Math.max(0, OUTFIT_SLOTS - outfits.length) }, (_, i) => <li key={`e${i}`} className="empty"><span /></li>)}
      </ul>
      <p className="hint">Tap a look to try it on, then save and go back to wear it. Pieces you have not bought stay in the shop.</p>
    </div>
  )
}
