import { CLOTH_COLORS, rupees } from '@winter-fest/shared'
import { useCallback, useEffect, useState } from 'react'
import { saveLocal } from '../lib/cookies.ts'
import { set } from '../lib/store.ts'
import { Field, NewPassword, SignIn, Sure, Tabs, check, useTask } from './bits.tsx'
import { type Business, type ProductRow, dropImage, imageUrl, sb, uploadImage, useSession } from './sb.ts'

export default function Shop() {
  const { session, recovering, recovered } = useSession()
  if (!sb) return <p>Business accounts are not open yet. Please check back soon, or <a href="/contact" target="_blank">contact us</a>.</p>
  if (session === null) return <p>Loading…</p>
  if (recovering && session) return <NewPassword done={recovered} />
  if (session) return <Dashboard key={session.user.id} uid={session.user.id} email={session.user.email ?? ''} />
  return <><p>Register your business, add your products, and get a market stall that players can walk up to.</p><SignIn register /></>
}

function Dashboard({ uid, email }: { uid: string; email: string }) {
  const [biz, setBiz] = useState<Business | null | undefined>()
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const r = await sb!.from('businesses').select('*').eq('owner', uid).maybeSingle()
    if (r.error) setError(r.error.message)
    else { setError(''); setBiz(r.data as Business | null) }
  }, [uid])
  useEffect(() => void load(), [load])
  const [boss, setBoss] = useState(false)
  const [tab, setTab] = useState<'Profile' | 'Products'>('Profile')
  useEffect(() => {
    void sb!.rpc('is_admin').then((r) => {
      if (r.data !== true) return
      setBoss(true)
      // Puts the Admin app on the home screen
      saveLocal('admin', true)
    })
  }, [])
  const out = <button className="btn" onClick={() => void sb!.auth.signOut()}>Sign out</button>
  if (error) return <><p className="note bad" role="alert">Your profile could not load: {error}</p><button className="btn" onClick={() => void load()}>Try again</button>{out}</>
  if (biz === undefined) return <p>Loading…</p>
  return (
    <>
      {boss && <button className="btn primary" onClick={() => set({ phone: 'admin' })}>Open Admin</button>}
      {biz ? <><h3>{biz.name}</h3><Status b={biz} /><Tabs all={['Profile', 'Products'] as const} tab={tab} pick={setTab} /></> : <p>Tell us about your business. You can change all of this later.</p>}
      {/* Stays mounted, so a half-written profile survives a look at the products */}
      <div hidden={biz !== null && tab === 'Products'}><Profile b={biz} uid={uid} email={email} saved={setBiz} /></div>
      {biz && tab === 'Products' && <Products biz={biz.id} uid={uid} />}
      {out}
    </>
  )
}

function Status({ b }: { b: Business }) {
  const text = {
    pending: 'Waiting for review. You can keep adding products while you wait.',
    approved: b.stall ? `You are live at stall ${b.stall}. Changes show up in the fest within a minute or so.` : 'Approved. We will give you a stall soon.',
    rejected: 'Not accepted.',
    suspended: 'Suspended. Players cannot see your stall.',
  }[b.status]
  return <div className={`status ${b.status}`} role="status"><p>{text}</p>{b.note && <p><b>Message from Winter Fest:</b> {b.note}</p>}</div>
}

function Picture({ label, path, file, onPick }: { label: string; path: string | null; file: File | null; onPick: (f: File | null) => void }) {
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
      <div>{src ? <img src={src} alt="" /> : <b aria-hidden="true">+</b>}<input type="file" accept="image/*" onChange={(e) => onPick(e.target.files?.[0] ?? null)} /></div>
    </label>
  )
}

function Profile({ b, uid, email, saved }: { b: Business | null; uid: string; email: string; saved: (b: Business) => void }) {
  const [color, setColor] = useState(b?.color ?? CLOTH_COLORS[0])
  const [logo, setLogo] = useState<File | null>(null)
  const { busy, run, note } = useTask()
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const v = (k: string) => String(f.get(k) ?? '').trim()
    void run(async () => {
      const site = v('website')
      const row = {
        name: v('name'), tagline: v('tagline'), about: v('about').replace(/\r\n/g, '\n'), color, phone: v('phone'), email: v('email'), website: site && !/^https?:\/\//i.test(site) ? `https://${site}` : site,
        instagram: v('instagram').replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, ''), contact_name: v('contact_name'), address: v('address'),
        ...(logo && { logo_path: await uploadImage(uid, logo, 512) }),
      }
      const q = b ? sb!.from('businesses').update(row).eq('id', b.id) : sb!.from('businesses').insert(row)
      const r = await q.select().single()
      if (r.error) {
        if (logo) dropImage(row.logo_path ?? null)
        throw r.error
      }
      if (logo && b) dropImage(b.logo_path)
      setLogo(null)
      saved(r.data as Business)
      return b ? 'Saved.' : 'Registered. We will review it soon.'
    })
  }
  return (
    <form className="card" onSubmit={submit}>
      <div className="two">
        <Field label="Business name" name="name" defaultValue={b?.name} minLength={2} maxLength={40} required />
        <Field label="Short line under your name" name="tagline" defaultValue={b?.tagline} maxLength={60} placeholder="Hot brews for cold nights" />
      </div>
      <label className="field"><span>About<i> optional</i></span><textarea name="about" rows={4} maxLength={600} defaultValue={b?.about} /></label>
      <div className="two">
        <Picture label="Logo" path={b?.logo_path ?? null} file={logo} onPick={setLogo} />
        <fieldset className="field"><legend>Stall color</legend><div className="swatches">{CLOTH_COLORS.map((c, i) => <button key={c} type="button" style={{ background: c }} aria-label={`Color ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)} />)}</div></fieldset>
      </div>
      <h3>Shown to players</h3>
      <div className="two">
        <Field label="Phone" name="phone" type="tel" defaultValue={b?.phone} maxLength={20} pattern="[0-9+\(\) \-]*" title="Digits, spaces, + and - only" />
        <Field label="Email" name="email" type="email" defaultValue={b?.email} maxLength={120} />
        <Field label="Website" name="website" defaultValue={b?.website} maxLength={200} placeholder="example.com" />
        <Field label="Instagram" name="instagram" defaultValue={b?.instagram} maxLength={80} placeholder="@yourshop" />
      </div>
      <h3>Only for us</h3>
      <div className="two">
        <Field label="Contact person" name="contact_name" defaultValue={b?.contact_name} maxLength={80} autoComplete="name" required />
        <Field label="Address" name="address" defaultValue={b?.address} maxLength={200} autoComplete="street-address" />
      </div>
      <p className="small">We also use your sign-in email, {email}, to reach you.</p>
      {note}
      <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : b ? 'Save profile' : 'Register business'}</button>
    </form>
  )
}

function Products({ biz, uid }: { biz: string; uid: string }) {
  const [list, setList] = useState<ProductRow[] | null>(null)
  const [edit, setEdit] = useState<ProductRow | 'new' | null>(null)
  const { run, note } = useTask()
  const load = useCallback(async () => setList(check(await sb!.from('products').select('*').eq('business', biz).order('created_at')).data as ProductRow[]), [biz])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(load), [load])
  const act = (work: () => Promise<{ error: { message: string } | null }>) => void run(async () => { check(await work()); await load() })
  return (
    <section className="card">
      <div className="row"><h3>{list?.length ?? 0} of 40</h3>{edit !== 'new' && <button className="btn primary" disabled={!list || list.length >= 40} onClick={() => setEdit('new')}>Add a product</button>}</div>
      {note}
      {edit === 'new' && <ProductForm biz={biz} uid={uid} p={null} close={() => setEdit(null)} saved={load} />}
      {list?.length === 0 && edit !== 'new' && <p className="small">Nothing here yet. Products show up when players open your stall.</p>}
      <ul className="products">
        {list?.map((p) => edit !== 'new' && edit?.id === p.id ? <li key={p.id}><ProductForm biz={biz} uid={uid} p={p} close={() => setEdit(null)} saved={load} /></li> : (
          <li key={p.id} className={p.available ? '' : 'off'}>
            {p.image_path ? <img src={imageUrl(p.image_path)} alt="" /> : <span className="noimg" />}
            <div><b>{p.name}</b><small>{[p.price_paise === null ? 'No price' : rupees(p.price_paise), !p.available && 'Hidden'].filter(Boolean).join(', ')}</small></div>
            <div className="acts">
              <button className="btn" onClick={() => setEdit(p)}>Edit</button>
              <button className="btn" onClick={() => act(async () => sb!.from('products').update({ available: !p.available }).eq('id', p.id))}>{p.available ? 'Hide' : 'Show'}</button>
              <Sure label="Delete" ask="Tap to delete" onClick={() => act(async () => { const r = await sb!.from('products').delete().eq('id', p.id); if (!r.error) dropImage(p.image_path); return r })} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProductForm({ biz, uid, p, close, saved }: { biz: string; uid: string; p: ProductRow | null; close: () => void; saved: () => Promise<void> }) {
  const [pic, setPic] = useState<File | null>(null)
  const { busy, run, note } = useTask()
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const price = String(f.get('price') ?? '').trim()
    void run(async () => {
      const row = { name: String(f.get('name')).trim(), about: String(f.get('about')).trim(), price_paise: price ? Math.round(Number(price) * 100) : null, ...(pic && { image_path: await uploadImage(uid, pic, 800) }) }
      const r = p ? await sb!.from('products').update(row).eq('id', p.id) : await sb!.from('products').insert({ ...row, business: biz })
      if (r.error) {
        dropImage(row.image_path ?? null)
        throw r.error
      }
      if (pic && p) dropImage(p.image_path)
      await saved()
      close()
    })
  }
  return (
    <form className="inner" onSubmit={submit}>
      <div className="two">
        <Field label="Name" name="name" defaultValue={p?.name} maxLength={60} required autoFocus />
        <Field label="Price in rupees" name="price" type="number" inputMode="decimal" min={0} max={1000000} step={0.01} defaultValue={p?.price_paise == null ? '' : p.price_paise / 100} />
      </div>
      <label className="field"><span>Description<i> optional</i></span><textarea name="about" rows={2} maxLength={240} defaultValue={p?.about} /></label>
      <Picture label="Photo" path={p?.image_path ?? null} file={pic} onPick={setPic} />
      {note}
      <div className="acts"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  )
}
