import { AD_MS, AD_TEXT_MAX, AD_TIERS, type AdTier, CLOTH_COLORS, DECOR, DECOR_IDS, PLOTS, RN_FEE_MAX, RN_FEE_MIN, STALL_FEE_MAX, STALL_FEE_MIN, CTA_LABEL, categoryOf, findCategories, type CtaKind, ctaOf, isStore, plotFull, plotName, slotText, stallFee, rupees, paiseFor } from '@winter-fest/shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sendBiz, useBiz } from '../lib/biz.ts'
import { saveLocal } from '../lib/cookies.ts'
import { set, useStore } from '../lib/store.ts'
import { signOut } from '../lib/account.ts'
import { Pic } from '../ui/Pic.tsx'
import { Field, NewPassword, SignIn, Sure, Tabs, useAutosave, useTask } from './bits.tsx'
import { type Business, type LostPictures, type ProductRow, copyImage, dropImage, imageUrl, shop, uploadImage, useSession } from './shop-api.ts'

/** `slot` is a free stall the owner walked up to, counting from 1. */
export default function Shop({ slot }: { slot?: number }) {
  const { session, resetting, done } = useSession()
  if (resetting) return <NewPassword done={done} />
  if (session === null) return <p>Loading…</p>
  if (session) return <Dashboard key={session.user.id} email={session.user.email} slot={slot} />
  return <><p>Register your business, add your products, and get a market stall or a store in Ramhlun North that players can walk up to.{slot ? ` ${plotFull(slot - 1)} is free right now.` : ''} A stall costs {STALL_FEE_MIN.toLocaleString('en-IN')} to {STALL_FEE_MAX.toLocaleString('en-IN')} coins depending on how close it is to where players arrive, and a store {RN_FEE_MIN.toLocaleString('en-IN')} to {RN_FEE_MAX.toLocaleString('en-IN')}, most in the middle of the street, paid when you ask for it and given back if we cannot take you.</p><SignIn register /></>
}

interface Mine { businesses: Business[]; admin: boolean; lost?: Record<string, LostPictures> }
/** Ads and analytics have their own tabs (Rin, 2026-12-21). */
const TABS = ['Profile', 'Products', 'Stall', 'Ads', 'Analytics'] as const
/** One account can run several businesses, each with its own profile, products and stall. */
function Dashboard({ email, slot }: { email: string; slot?: number }) {
  const [list, setList] = useState<Business[] | undefined>()
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [boss, setBoss] = useState(false)
  const [lost, setLost] = useState<Record<string, LostPictures>>({})
  const load = useCallback(async () => {
    try {
      const r = await shop<Mine>('GET', 'mine')
      setError('')
      setList(r.businesses)
      setBoss(r.admin)
      setLost(r.lost ?? {})
      // Puts the Admin app on the home screen
      if (r.admin) saveLocal('admin', true)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => void load(), [load])
  /** After a picture went up or a product went away. Only for those with something missing, and not a word when it fails. */
  const recheck = (id: string) => { if (lost[id]) void shop<Mine>('GET', 'mine').then((r) => setLost(r.lost ?? {}), () => {}) }
  const out = <button className="btn" onClick={() => void signOut()}>Sign out</button>
  if (error) return <><p className="note bad" role="alert">Your profile could not load: {error}</p><button className="btn" onClick={() => void load()}>Try again</button>{out}</>
  if (list === undefined) return <p>Loading…</p>
  // Walking up to a free stall opens a business that has no stall yet, or a new one
  const wanted = picked ?? (slot ? (list.find((b) => !(b.status === 'approved' && b.stall))?.id ?? 'new') : (list[0]?.id ?? 'new'))
  const biz = list.find((b) => b.id === wanted) ?? null
  const saved = (b: Business) => {
    setList((l) => (l?.some((x) => x.id === b.id) ? l.map((x) => (x.id === b.id ? b : x)) : [...(l ?? []), b]))
    setPicked(b.id)
    recheck(b.id)
  }
  return (
    <>
      {boss && <button className="btn primary" onClick={() => set({ modal: { k: 'admin' }, phone: null })}>Open Admin</button>}
      {list.length > 0 && (
        <div className="biz-pick" role="group" aria-label="Your businesses">
          {list.map((b) => <button key={b.id} type="button" aria-pressed={b.id === biz?.id} onClick={() => setPicked(b.id)}><b>{b.name}</b><small>{b.status === 'approved' && b.stall ? plotFull(b.stall - 1) : b.status === 'approved' ? 'Approved' : b.status === 'pending' ? 'In review' : b.status === 'rejected' ? 'Not accepted' : 'Suspended'}</small></button>)}
          <button type="button" aria-pressed={!biz} onClick={() => setPicked('new')}><b>+ Add a business</b><small>Another stall</small></button>
        </div>
      )}
      <OneBusiness key={biz?.id ?? 'new'} biz={biz} first={!list.length} mine={list} email={email} slot={slot && (!biz || !(biz.status === 'approved' && biz.stall)) ? slot : undefined} saved={saved} lost={biz ? lost[biz.id] : undefined} recheck={() => { if (biz) recheck(biz.id) }} />
      {out}
    </>
  )
}

function OneBusiness({ biz, first, mine, email, slot, saved, lost, recheck }: { biz: Business | null; first: boolean; mine: Business[]; email: string; slot?: number; saved: (b: Business) => void; lost?: LostPictures; recheck: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(slot ? 'Stall' : 'Profile')
  // A new business can start as a copy of one the owner already runs
  const [fromId, setFromId] = useState('')
  const from = mine.find((b) => b.id === fromId)
  return (
    <>
      {biz ? <><h3>{biz.name}</h3><Status b={biz} />{lost && <Lost {...lost} />}<Tabs all={TABS} tab={tab} pick={setTab} /></>
        : <p>{first ? 'Tell us about your business. You can change all of this later.' : 'Add another business. It gets its own profile, products and stall, and is reviewed on its own.'}{slot ? ` Once you are registered, ask for stall ${slot} in the Stall tab.` : ''}</p>}
      {!biz && mine.length > 0 && (
        <label className="field"><span>Start from<i> a copy brings the profile, logo and products</i></span>
          <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
            <option value="">A blank profile</option>
            {mine.map((b) => <option key={b.id} value={b.id}>A copy of {b.name}</option>)}
          </select>
        </label>
      )}
      {/* Stays mounted, so a half-written profile survives a look at the products */}
      <div hidden={biz !== null && tab !== 'Profile'}><Profile key={fromId} b={biz} from={from} email={email} saved={(b) => { saved(b); if (!biz) setTab('Stall') }} /></div>
      {biz && tab === 'Products' && <Products biz={biz.id} phone={biz.phone} recheck={recheck} />}
      {biz && (tab === 'Stall' || tab === 'Ads' || tab === 'Analytics') && <StallTab b={biz} slot={slot} part={tab} />}
    </>
  )
}

/** Goes away by itself once every picture is there again. */
function Lost({ logo, photos }: LostPictures) {
  const what = [logo && 'your logo', photos > 0 && `${photos} product ${photos === 1 ? 'photo' : 'photos'}`].filter(Boolean).join(' and ')
  const where = [logo && 'Add your logo under Profile', photos > 0 && `${logo ? 'your' : 'Add your'} photos under Products, with Edit`].filter(Boolean).join(', and ')
  return <div className="note warn" role="status"><p><b>Please upload your pictures again.</b> We moved to a new database and could not bring {what} along. Everything else is safe.</p><p>{where}.</p></div>
}

function Status({ b }: { b: Business }) {
  const text = {
    pending: 'Waiting for review. You can keep adding products while you wait.',
    approved: b.stall ? `You are live at ${slotText(b.stall)}. Changes show up in the fest within a minute or so.` : 'Approved. We will give you a stall soon.',
    rejected: 'Not accepted.',
    suspended: 'Suspended. Players cannot see your stall.',
  }[b.status]
  return <div className={`status ${b.status}`} role="status"><p>{text}</p>{b.note && <p><b>Message from Winter Fest:</b> {b.note}</p>}</div>
}

function Picture({ label, path, file, onPick, hint }: { label: string; path: string | null; file: File | null; onPick: (f: File | null) => void; hint?: string }) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) return setPreview('')
    const u = URL.createObjectURL(file)
    setPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  const src = preview || (path ? imageUrl(path) : '')
  return (
    <label className="field pic"><span>{label}<i> optional</i></span>
      <div><Pic src={src || null} none={<b aria-hidden="true">+</b>} /><input type="file" accept="image/*" onChange={(e) => onPick(e.target.files?.[0] ?? null)} /></div>
      {hint && <small>{hint}</small>}
    </label>
  )
}

/** Logos are shown square on the stall banner, the ads and the drones. Anything else gets cropped or framed, the owner's pick. */
function useSquare(file: File | null) {
  const [ratio, setRatio] = useState(1)
  useEffect(() => {
    if (!file) return setRatio(1)
    let live = true
    void createImageBitmap(file).then((b) => { if (live) setRatio(b.width / b.height); b.close() }, () => {})
    return () => { live = false }
  }, [file])
  return Math.abs(ratio - 1) > 0.04
}

/** A searchable list of what a business can sell. The goods at the stall follow the pick. */
function CategoryPick({ value, set }: { value: string; set: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const cur = categoryOf(value)
  const list = findCategories(q)
  const pick = (id: string) => { set(id); setOpen(false); (document.activeElement as HTMLElement | null)?.blur() }
  // On a phone the keyboard covers the lower half: bring the box to the top of what is still visible and fit the
  // list in the space between it and the keyboard (Rin, 2026-12-24)
  const box = useRef<HTMLInputElement>(null)
  const [room, setRoom] = useState(260)
  useEffect(() => {
    if (!open) return
    const vv = window.visualViewport
    const fit = () => {
      const el = box.current
      if (!el) return
      const view = vv ? vv.height : window.innerHeight
      if (el.getBoundingClientRect().bottom > view * 0.45) el.scrollIntoView({ block: 'start' })
      const below = view + (vv?.offsetTop ?? 0) - el.getBoundingClientRect().bottom - 12
      setRoom(Math.max(140, Math.min(260, Math.floor(below))))
    }
    const t = [setTimeout(fit, 60), setTimeout(fit, 350)]
    vv?.addEventListener('resize', fit)
    return () => { t.forEach(clearTimeout); vv?.removeEventListener('resize', fit) }
  }, [open])
  return (
    <div className="field cat-pick">
      <span>Category<i> sets the goods shown at your stall</i></span>
      <input ref={box} type="search" role="combobox" aria-expanded={open} aria-controls="cat-list" autoComplete="off" value={open ? q : cur?.name ?? ''} placeholder="Search, like bakery, puan or phones"
        onFocus={() => { setQ(''); setOpen(true) }} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (list[0]) pick(list[0].id) } else if (e.key === 'Escape') setOpen(false) }} />
      {open && (
        <ul className="cat-list" id="cat-list" role="listbox" style={{ maxHeight: room }}>
          {list.map((c) => <li key={c.id}><button type="button" role="option" aria-selected={c.id === value} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c.id)}><b>{c.name}</b><small>{c.group}</small></button></li>)}
          {!list.length && <li className="small">Nothing found. Try another word, or pick Something else.</li>}
        </ul>
      )}
    </div>
  )
}

function Profile({ b, from, email, saved }: { b: Business | null; from?: Business; email: string; saved: (b: Business) => void }) {
  // A copy fills the form from another business; it is still saved as a new one
  const d = b ?? from ?? null
  const [color, setColor] = useState(d?.color ?? CLOTH_COLORS[0])
  const [cat, setCat] = useState(d?.category ?? '')
  const [logo, setLogo] = useState<File | null>(null)
  const [fit, setFit] = useState<'crop' | 'fit'>('fit')
  const odd = useSquare(logo)
  const { busy, run, note } = useTask()
  const form = useRef<HTMLFormElement>(null)
  // A registered business saves each change by itself; a new one is registered with the button
  const live = useAutosave(async () => {
    const el = form.current
    if (!b || !el) return
    if (!el.checkValidity()) throw new Error('Not saved yet: fix the field that is marked.')
    await save(new FormData(el))
  })
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } if (b) live.kick() }, [color, cat, fit]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (logo && b) live.kick() }, [logo]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (b) { void live.flush(); return }
    void run(() => save(new FormData(e.currentTarget)))
  }
  async function save(f: FormData): Promise<string> {
    const v = (k: string) => String(f.get(k) ?? '').trim()
    {
      const site = v('website')
      const row = {
        name: v('name'), ...(cat && { category: cat }), tagline: v('tagline'), about: v('about').replace(/\r\n/g, '\n'), color, phone: v('phone'), email: v('email'), website: site && !/^https?:\/\//i.test(site) ? `https://${site}` : site,
        instagram: v('instagram').replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, ''), contact_name: v('contact_name'), address: v('address'),
        ...(logo ? { logo_path: await uploadImage(logo, 512, fit) } : !b && from?.logo_path ? { logo_path: await copyImage(from.logo_path) } : {}),
      }
      const made = await shop<Business>('POST', b ? `businesses/${b.id}` : 'businesses', row).catch((e) => {
        if (logo) dropImage(row.logo_path ?? null)
        throw e
      })
      if (logo && b) dropImage(b.logo_path)
      setLogo(null)
      let copied = ''
      if (!b && from) {
        // Products come along too, each photo copied so either business can change its own
        const ps = await shop<ProductRow[]>('GET', `products?business=${from.id}`).catch(() => [])
        let n = 0
        for (const p of ps) {
          const img = await copyImage(p.image_path)
          const row = { business: made.id, name: p.name, about: p.about, price_paise: p.price_paise, image_path: img, available: p.available, ...(p.cta_kind && { cta_kind: p.cta_kind, cta_label: p.cta_label, cta_url: p.cta_url }) }
          await shop('POST', 'products', row).then(() => n++, () => dropImage(img))
        }
        copied = ` Copied ${n} of ${ps.length} products from ${from.name}.`
      }
      saved(made)
      return b ? 'Saved.' : `Registered. We will review it soon.${copied}`
    }
  }
  return (
    <form ref={form} className="card" onSubmit={submit} onInput={() => b && live.kick()}>
      <div className="two">
        <Field label="Business name" name="name" defaultValue={d?.name} minLength={2} maxLength={40} required />
        <Field label="Short line under your name" name="tagline" defaultValue={d?.tagline} maxLength={60} placeholder="Hot brews for cold nights" />
      </div>
      <CategoryPick value={cat} set={setCat} />
      <label className="field"><span>About<i> optional</i></span><textarea name="about" rows={4} maxLength={600} defaultValue={d?.about} /></label>
      <div className="two">
        <div className="field">
          <Picture label="Logo" path={d?.logo_path ?? null} file={logo} onPick={setLogo} hint="Square, 1:1, at least 512 by 512. It goes on your banner, ads and the drone show." />
          {odd && (
            <div className="note warn" role="status">
              <p>This logo is not square, so it would look stretched. How should it fit?</p>
              <div className="seg" role="group" aria-label="Make the logo square">
                <button type="button" aria-pressed={fit === 'fit'} onClick={() => setFit('fit')}>Fit inside, white edges</button>
                <button type="button" aria-pressed={fit === 'crop'} onClick={() => setFit('crop')}>Crop the middle</button>
              </div>
            </div>
          )}
        </div>
        <fieldset className="field"><legend>Stall color</legend><div className="swatches">{CLOTH_COLORS.map((c, i) => <button key={c} type="button" style={{ background: c }} aria-label={`Color ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)} />)}</div></fieldset>
      </div>
      <h3>Shown to players</h3>
      <div className="two">
        <Field label="Phone" name="phone" type="tel" defaultValue={d?.phone} maxLength={20} pattern="[0-9+\(\) \-]*" title="Digits, spaces, + and - only" />
        <Field label="Email" name="email" type="email" defaultValue={d?.email} maxLength={120} />
        <Field label="Website" name="website" defaultValue={d?.website} maxLength={200} placeholder="example.com" />
        <Field label="Instagram" name="instagram" defaultValue={d?.instagram} maxLength={80} placeholder="@yourshop" />
      </div>
      <h3>Only for us</h3>
      <div className="two">
        <Field label="Contact person" name="contact_name" defaultValue={d?.contact_name} maxLength={80} autoComplete="name" required />
        <Field label="Address" name="address" defaultValue={d?.address} maxLength={200} autoComplete="street-address" />
      </div>
      <p className="small">We also use your sign-in email, {email}, to reach you.</p>
      {b ? live.note : <>{note}<button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Register business'}</button></>}
    </form>
  )
}

function Products({ biz, phone, recheck }: { biz: string; phone?: string; recheck: () => void }) {
  const [list, setList] = useState<ProductRow[] | null>(null)
  const [edit, setEdit] = useState<ProductRow | 'new' | null>(null)
  const { run, note } = useTask()
  const load = useCallback(async () => setList(await shop<ProductRow[]>('GET', `products?business=${biz}`)), [biz])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(load), [load])
  const act = (work: () => Promise<unknown>) => void run(async () => { await work(); await load() })
  return (
    <section className="card">
      <div className="row"><h3>{list?.length ?? 0} of 40</h3>{edit !== 'new' && <button className="btn primary" disabled={!list || list.length >= 40} onClick={() => setEdit('new')}>Add a product</button>}</div>
      {note}
      {edit === 'new' && <ProductForm biz={biz} p={null} close={() => setEdit(null)} saved={load} recheck={recheck} phone={phone} />}
      {list?.length === 0 && edit !== 'new' && <p className="small">Nothing here yet. Products show up when players open your stall.</p>}
      <ul className="products">
        {list?.map((p) => edit !== 'new' && edit?.id === p.id ? <li key={p.id}><ProductForm biz={biz} p={p} close={() => setEdit(null)} saved={load} recheck={recheck} phone={phone} /></li> : (
          <li key={p.id} className={p.available ? '' : 'off'}>
            <Pic src={p.image_path && imageUrl(p.image_path)} none={<span className="noimg" />} />
            <div><b>{p.name}</b><small>{[p.price_paise === null ? 'No price' : rupees(p.price_paise), !p.available && 'Hidden'].filter(Boolean).join(', ')}</small></div>
            <div className="acts">
              <button className="btn" onClick={() => setEdit(p)}>Edit</button>
              <button className="btn" onClick={() => act(() => shop('POST', `products/${p.id}`, { available: !p.available }))}>{p.available ? 'Hide' : 'Show'}</button>
              <Sure label="Delete" ask="Tap to delete" onClick={() => act(async () => { await shop('DELETE', `products/${p.id}`); dropImage(p.image_path); recheck() })} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProductForm({ biz, p, close, saved, recheck, phone }: { biz: string; p: ProductRow | null; close: () => void; saved: () => Promise<void>; recheck: () => void; phone?: string }) {
  const [pic, setPic] = useState<File | null>(null)
  const [kind, setKind] = useState<CtaKind | ''>(p?.cta_kind ?? '')
  const form = useRef<HTMLFormElement>(null)
  // The product saves itself as it is typed; a new one is added once it has a name
  const id = useRef(p?.id ?? null)
  const shown = useRef(p?.image_path ?? null)
  const live = useAutosave(async () => {
    const el = form.current
    if (!el) return
    if (!el.checkValidity()) throw new Error(id.current ? 'Not saved yet: fix the field that is marked.' : 'Give it a name and it is added.')
    const f = new FormData(el)
    const price = String(f.get('price') ?? '').trim()
    {
      const to = String(f.get('cta_url') ?? '').trim()
      if (kind && !ctaOf(kind, '', to)) throw new Error(kind === 'link' ? 'The button link has to start with https://' : 'Put a phone number with 6 to 15 digits for the button.')
      const cta = kind ? { cta_kind: kind, cta_label: String(f.get('cta_label') ?? '').trim().slice(0, 24), cta_url: to } : { cta_kind: null, cta_label: '', cta_url: '' }
      const row = { name: String(f.get('name')).trim(), about: String(f.get('about')).trim(), price_paise: price ? Math.round(Number(price) * 100) : null, ...cta, ...(pic && { image_path: await uploadImage(pic, 800) }) }
      const kept = await (id.current ? shop<ProductRow>('POST', `products/${id.current}`, row) : shop<ProductRow>('POST', 'products', { ...row, business: biz })).catch((e) => {
        dropImage(row.image_path ?? null)
        throw e
      })
      id.current = kept.id
      if (pic) { dropImage(shown.current); shown.current = row.image_path ?? null; setPic(null); recheck() }
    }
  })
  useEffect(() => { if (pic) live.kick() }, [pic]) // eslint-disable-line react-hooks/exhaustive-deps
  const kinds = useRef(true)
  useEffect(() => { if (kinds.current) { kinds.current = false; return } live.kick() }, [kind]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = async () => {
    // A failed save keeps the form open with its error, unless nothing was typed in a new product yet
    const fine = await live.flush()
    if (!fine && (id.current || String(new FormData(form.current!).get('name') ?? '').trim())) return
    await saved()
    close()
  }
  return (
    <form ref={form} className="inner" onSubmit={(e) => { e.preventDefault(); void done() }} onInput={() => live.kick()}>
      <div className="two">
        <Field label="Name" name="name" defaultValue={p?.name} maxLength={60} required autoFocus />
        <Field label="Price in rupees" name="price" type="number" inputMode="decimal" min={0} max={1000000} step={0.01} defaultValue={p?.price_paise == null ? '' : p.price_paise / 100} />
      </div>
      <label className="field"><span>Description<i> optional</i></span><textarea name="about" rows={2} maxLength={240} defaultValue={p?.about} /></label>
      <Picture label="Photo" path={shown.current} file={pic} onPick={setPic} />
      <label className="field"><span>Button<i> optional</i></span>
        <select value={kind} onChange={(e) => setKind(e.target.value as CtaKind | '')}>
          <option value="">No button</option>
          <option value="link">Open a link (order page, menu, shop)</option>
          <option value="call">Call a number</option>
          <option value="whatsapp">WhatsApp a number</option>
        </select>
      </label>
      {kind && <div className="two">
        <Field key={`l${kind}`} label="Button text" name="cta_label" maxLength={24} placeholder={CTA_LABEL[kind]} defaultValue={p?.cta_kind === kind ? p.cta_label : ''} />
        <Field key={`u${kind}`} label={kind === 'link' ? 'Link' : 'Phone number'} name="cta_url" type={kind === 'link' ? 'url' : 'tel'} maxLength={300} required placeholder={kind === 'link' ? 'https://' : '+91 98765 43210'} defaultValue={p?.cta_kind === kind ? p.cta_url : kind === 'link' ? '' : phone ?? ''} />
      </div>}
      {live.note}
      <div className="acts"><button className="btn primary">Done</button></div>
    </form>
  )
}

const left = (until: number) => { const h = Math.max(0, (until - Date.now()) / 3_600_000); return h >= 1 ? `${Math.round(h)} h left` : `${Math.max(1, Math.round(h * 60))} min left` }

/** Ask for a stall, then run ads and dress it up once it is live. Coins are in the game, so this talks to the game server. */
function StallTab({ b, slot, part }: { b: Business; slot?: number; part: 'Stall' | 'Ads' | 'Analytics' }) {
  const mine = useBiz((s) => s.mine)
  const account = useStore((s) => s.account)
  useEffect(() => { if (account) sendBiz({ do: 'mine', biz: b.id }) }, [account, b.id, b.status, b.stall])
  if (!account) return <section className="card"><p>Connecting your ID to the fest. If this does not go away, reload the page.</p></section>
  // Only what the server said about this business
  if (mine?.biz !== b.id) return <p>Loading…</p>
  const live = b.status === 'approved' && b.stall ? b.stall : null
  if (!live) return part === 'Stall' ? <Request b={b} slot={slot} /> : <section className="card"><p>{part === 'Ads' ? 'Ads' : 'Analytics'} open once your stall is live. Ask for a stall in the Stall tab first.</p></section>
  if (part === 'Ads') return <Ads stall={live} biz={b.id} />
  if (part === 'Analytics') return <Insights stall={live} biz={b.id} />
  return <><section className="card"><p>You are live at {slotText(live)}. Run ads in the Ads tab, and see who visits in Analytics.</p></section><Tune biz={b.id} /><Decorations biz={b.id} /></>
}

const WEEKDAY = (offset: number) => new Date(Date.now() - offset * 86_400_000).toLocaleDateString([], { weekday: 'short', timeZone: 'Asia/Kolkata' })
/** Who came by: visitors, likes, which products people opened, and how often the ads came on. */
function Insights({ stall, biz }: { stall: number; biz: string }) {
  const ins = useBiz((s) => s.mine?.insights)
  const all = useStore((s) => s.stalls)
  const products = useMemo(() => all.find((x) => x.n === stall - 1)?.products ?? [], [all, stall])
  if (!ins) return null
  const top = Math.max(1, ...ins.days)
  const ranked = [...products].sort((a, b) => (ins.views[b.id]?.total ?? 0) - (ins.views[a.id]?.total ?? 0))
  const num = (n: number) => n.toLocaleString('en-IN')
  return (
    <section className="card">
      <h2>Analytics</h2>
      <p className="small">A visitor is someone who opened your stall in the game, counted once a day. Product views count each person once a day too. Your own visits are left out.</p>
      <div className="insight-nums">
        <div><b>{num(ins.visitors.today)}</b><small>Visitors today</small></div>
        <div><b>{num(ins.visitors.week)}</b><small>This week</small></div>
        <div><b>{num(ins.visitors.total)}</b><small>All time</small></div>
        <div><b>{num(ins.likes)}</b><small>Likes{ins.likesWeek ? `, ${num(ins.likesWeek)} this week` : ''}</small></div>
        <div><b>{num(ins.adShows)}</b><small>Times your ads came on</small></div>
      </div>
      <div className="insight-days" role="img" aria-label={`Visitors over the last 7 days: ${ins.days.join(', ')}`}>
        {ins.days.map((v, i) => <div key={i}><small>{v}</small><i style={{ height: `${(v / top) * 60}px` }} /><small>{WEEKDAY(6 - i)}</small></div>)}
      </div>
      {products.length > 0 && (
        <>
          <h3>Product views</h3>
          <ul className="list">{ranked.map((p) => <li key={p.id}><div><b>{p.name}</b><small>{num(ins.views[p.id]?.total ?? 0)} views, {num(ins.views[p.id]?.week ?? 0)} this week</small></div></li>)}</ul>
        </>
      )}
      <button className="btn" onClick={() => sendBiz({ do: 'mine', biz })}>Refresh</button>
    </section>
  )
}

function Request({ b, slot }: { b: Business; slot?: number }) {
  const mine = useBiz((s) => s.mine)
  const coins = useStore((s) => s.coins)
  const booked = useStore((s) => s.stalls)
  const req = mine?.request ?? null
  const taken = new Set(booked.filter((x) => !x.test).map((x) => x.n + 1))
  const first = [slot, req?.status === 'paid' ? req.slot : undefined].find((n) => n && !taken.has(n)) ?? PLOTS.findIndex((p, i) => p && !taken.has(i + 1)) + 1
  const [pick, setPick] = useState(first)
  const [sure, setSure] = useState(false)
  const fee = stallFee(pick)
  const paid = req?.status === 'paid'
  const go = () => {
    if (!paid && !sure) return setSure(true)
    setSure(false)
    sendBiz({ do: 'request', slot: pick, biz: b.id })
  }
  return (
    <section className="card">
      <h2>Ask for a stall or store</h2>
      {b.status === 'rejected' || b.status === 'suspended' ? <p>Your business is {b.status}. Message us before asking again.</p> : null}
      {paid ? <p className="note" role="status">You paid {req.paid.toLocaleString('en-IN')} coins for {slotText(req.slot)} on {new Date(req.ts).toLocaleDateString([], { dateStyle: 'medium' })}. We approve requests by hand, usually within a day.</p>
        : req?.status === 'refunded' ? <p className="note bad" role="status">Your last request was not accepted and the {req.paid.toLocaleString('en-IN')} coins went back to your wallet.</p>
        : <p>Stalls cost <b>{STALL_FEE_MIN.toLocaleString('en-IN')} to {STALL_FEE_MAX.toLocaleString('en-IN')} coins</b>: the closer to where players arrive, the more it costs. Stores in Ramhlun North, the street behind the back yard, cost <b>{RN_FEE_MIN.toLocaleString('en-IN')} to {RN_FEE_MAX.toLocaleString('en-IN')} coins</b>, most in the middle. You pay now, and if we cannot take you, every coin goes back. Pick the one you want: walk up to it, or choose here.</p>}
      {[false, true].map((stores) => (
        <div key={String(stores)}>
          <h3>{stores ? 'Stores in Ramhlun North' : 'Market stalls'}</h3>
          <div className="stall-grid" role="group" aria-label={stores ? 'Pick a store in Ramhlun North' : 'Pick a stall'}>
            {PLOTS.map((p, i) => {
              if (!p || isStore(i) !== stores) return null
              const n = i + 1
              return <button key={n} type="button" aria-label={plotFull(i)} aria-pressed={pick === n} disabled={taken.has(n)} onClick={() => { setPick(n); setSure(false) }}><b>{plotName(i).split(' ')[1]}</b><small>{taken.has(n) ? 'Taken' : `${stallFee(n).toLocaleString('en-IN')} coins`}</small></button>
            })}
          </div>
        </div>
      ))}
      {paid ? <button className="btn primary" disabled={pick === req.slot} onClick={go}>{pick === req.slot ? `Asked for ${slotText(pick)}` : fee > req.paid ? `Ask for ${slotText(pick)} instead, ${(fee - req.paid).toLocaleString('en-IN')} more coins` : fee < req.paid ? `Ask for ${slotText(pick)} instead, ${(req.paid - fee).toLocaleString('en-IN')} coins back` : `Ask for ${slotText(pick)} instead`}</button>
        : coins < fee ? <button className="btn primary" onClick={() => set({ modal: { k: 'coins' } })}>Top up: you have {coins.toLocaleString('en-IN')} of {fee.toLocaleString('en-IN')} coins</button>
        : <button className="btn primary" onClick={go}>{sure ? `Pay ${fee.toLocaleString('en-IN')} coins for ${slotText(pick)}?` : `Request ${slotText(pick)}, ${fee.toLocaleString('en-IN')} coins`}</button>}
    </section>
  )
}

const NO_ADS: NonNullable<NonNullable<ReturnType<typeof useBiz.getState>['mine']>['pastAds']> = []
function Ads({ stall, biz }: { stall: number; biz: string }) {
  // Select the stored list and filter outside: a selector that builds a new array every time makes
  // zustand 5 re-render forever, which crashed this tab
  const all = useBiz((s) => s.ads)
  const ads = useMemo(() => all.filter((a) => a.n === stall - 1), [all, stall])
  const coins = useStore((s) => s.coins)
  const [tier, setTier] = useState<AdTier>('basic')
  const [text, setText] = useState('')
  const [sure, setSure] = useState(false)
  const past = useBiz((s) => s.mine?.pastAds) ?? NO_ADS
  const [again, setAgain] = useState<number | null>(null)
  const rerun = (a: (typeof past)[number]) => {
    const price = AD_TIERS.find((x) => x.id === a.tier)?.coins ?? 0
    if (coins < price) return set({ modal: { k: 'coins' } })
    if (again !== a.id) return setAgain(a.id)
    setAgain(null)
    sendBiz({ do: 'ad', tier: a.tier, text: a.text, biz })
  }
  const t = AD_TIERS.find((x) => x.id === tier)!
  const buy = () => {
    if (coins < t.coins) return set({ modal: { k: 'coins' } })
    if (!sure) return setSure(true)
    setSure(false)
    sendBiz({ do: 'ad', tier, text, biz })
    setText('')
  }
  return (
    <section className="card">
      <h2>Run an ad</h2>
      <p className="small">An ad runs for {AD_MS / 3_600_000} hours with your logo, name and a short line. It takes turns with other ads in between the camera and super chats, and you get a note in the game each time it comes on.</p>
      <div className="tiers">{AD_TIERS.map((x) => <button key={x.id} type="button" aria-pressed={x.id === tier} onClick={() => { setTier(x.id); setSure(false) }}><b>{x.label}</b><span>{x.where}</span><span>{rupees(paiseFor(x.coins))} a day ({x.coins.toLocaleString('en-IN')} coins)</span></button>)}</div>
      <label className="field"><span>Line under your name<i> optional</i></span><input value={text} maxLength={AD_TEXT_MAX} placeholder="Hot momos, 10% off tonight" onChange={(e) => { setText(e.target.value); setSure(false) }} /></label>
      <button className="btn primary" onClick={buy}>{coins < t.coins ? `Top up: ${t.coins.toLocaleString('en-IN')} coins needed` : sure ? `Pay ${t.coins.toLocaleString('en-IN')} coins (${rupees(paiseFor(t.coins))})?` : `Run a ${t.label.toLowerCase()} ad for ${rupees(paiseFor(t.coins))}`}</button>
      {ads.length > 0 && <ul className="list">{ads.map((a) => <li key={a.id}><div><b>{AD_TIERS.find((x) => x.id === a.tier)?.label} ad</b><small>{a.text || 'Name and logo'}</small><small>{a.from > Date.now() ? `Starts ${new Date(a.from).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : left(a.until)}{a.shows ? `, shown ${a.shows.toLocaleString('en-IN')} ${a.shows === 1 ? 'time' : 'times'}` : ''}</small></div></li>)}</ul>}
      {past.length > 0 && <>
        <h3>Past ads</h3>
        <ul className="list">{past.map((a) => { const p = AD_TIERS.find((x) => x.id === a.tier); return (
          <li key={a.id}><div><b>{p?.label} ad</b><small>{a.text || 'Name and logo'}</small><small>Ended {new Date(a.until).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}{a.shows ? `, shown ${a.shows.toLocaleString('en-IN')} ${a.shows === 1 ? 'time' : 'times'}` : ''}</small></div>
            <button className={again === a.id ? 'btn primary' : 'btn'} onClick={() => rerun(a)}>{again === a.id ? `Pay ${(p?.coins ?? 0).toLocaleString('en-IN')} coins?` : `Re-run, ${rupees(paiseFor(p?.coins ?? 0))}`}</button></li>
        ) })}</ul>
      </>}
    </section>
  )
}

const NONE: Record<string, boolean> = {}
/** Music for the stall (Rin, 2026-12-23): a song from YouTube, soft for people walking by and louder when they open the stall. */
function Tune({ biz }: { biz: string }) {
  const cur = useBiz((s) => s.mine?.tune) ?? ''
  const [url, setUrl] = useState('')
  return (
    <section className="card">
      <h2>Stall music</h2>
      <p className="small">Paste a YouTube link to a song. People hear it softly when they walk past your stall, and louder when they open it. Songs only, like song requests.</p>
      {cur && <p className="small">Playing now: <a href={`https://youtu.be/${cur}`} target="_blank" rel="noopener">youtu.be/{cur}</a></p>}
      <label className="field"><span>YouTube link</span><input value={url} inputMode="url" placeholder="https://youtu.be/…" onChange={(e) => setUrl(e.target.value)} /></label>
      <button className="btn primary" disabled={!url.trim()} onClick={() => { sendBiz({ do: 'tune', url: url.trim(), biz }); setUrl('') }}>{cur ? 'Play this instead' : 'Play this at my stall'}</button>
      {cur && <button className="btn" onClick={() => sendBiz({ do: 'tune', url: '', biz })}>Turn the music off</button>}
    </section>
  )
}

function Decorations({ biz }: { biz: string }) {
  const owned = useBiz((s) => s.mine?.decor) ?? NONE
  const coins = useStore((s) => s.coins)
  const [sure, setSure] = useState<string | null>(null)
  return (
    <section className="card">
      <h2>Dress up your stall</h2>
      <p className="small">Bought once, yours for good. Switch them on and off as you like.</p>
      <ul className="list">{DECOR_IDS.map((id) => {
        const d = DECOR[id]
        const has = id in owned
        return (
          <li key={id}><div><b>{d.name}</b><small>{d.hint}</small></div>
            {has ? <button className={owned[id] ? 'btn primary' : 'btn'} onClick={() => sendBiz({ do: 'decor', id, on: !owned[id], biz })}>{owned[id] ? 'On' : 'Off'}</button>
              : <button className={sure === id ? 'btn primary' : 'btn'} onClick={() => { if (coins < d.coins) return set({ modal: { k: 'coins' } }); if (sure !== id) return setSure(id); setSure(null); sendBiz({ do: 'decor', id, biz }) }}>{sure === id ? `Buy for ${d.coins}?` : `${d.coins} coins`}</button>}
          </li>
        )
      })}</ul>
    </section>
  )
}
