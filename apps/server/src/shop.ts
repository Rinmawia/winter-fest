import { plotName, stallOk } from '@winter-fest/shared'
import { type AccountEnv, type Login, adminId, whoIs } from './accounts.ts'

/**
 * Businesses, their products and their pictures, for My stall and Admin. The database has no access rules of its
 * own, so every query here says whose rows it may touch: owners see and change their own, admins see and review all,
 * and players only ever get what stalls.ts sends out.
 */
export interface ShopEnv extends AccountEnv { PICS: R2Bucket }

const PRODUCTS_MAX = 40
/** A logo, 40 product photos and the replacements on their way in. */
const PICS_MAX = 80
const PIC_BYTES = 1024 * 1024
export const PIC_PATH = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,80}$/
const now = () => new Date().toISOString()

class No extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

type Check = (v: unknown, who: Login) => boolean
const text = (max: number, like?: RegExp): Check => (v) => typeof v === 'string' && v.length <= max && (!like || like.test(v))
/** Only somebody's own pictures go on their business. */
const picture: Check = (v, who) => v === null || (typeof v === 'string' && PIC_PATH.test(v) && v.startsWith(`${who.id}/`))
/** What an owner may write. Status, stall and the review note are not here. */
const BUSINESS: Record<string, Check> = {
  name: (v) => typeof v === 'string' && v.trim().length >= 2 && v.length <= 40,
  tagline: text(60), about: text(600), color: text(7, /^#[0-9a-f]{6}$/), category: text(20, /^[a-z]*$/), logo_path: picture,
  phone: text(20, /^[0-9+() -]*$/), email: text(120), website: text(200, /^(https?:\/\/\S+)?$/i), instagram: text(30, /^[A-Za-z0-9._]*$/),
  contact_name: text(80), address: text(200),
}
const PRODUCT: Record<string, Check> = {
  name: (v) => typeof v === 'string' && v.trim().length >= 1 && v.length <= 60,
  about: text(240), price_paise: (v) => v === null || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100_000_000), image_path: picture,
  available: (v) => typeof v === 'boolean', cta_kind: (v) => v === null || v === 'link' || v === 'call' || v === 'whatsapp', cta_label: text(24), cta_url: text(300),
}
/** The columns to write, all of them known names, and their checked values. */
function row(body: Record<string, unknown>, rules: Record<string, Check>, who: Login): [string[], (string | number | null)[]] {
  const cols = Object.keys(rules).filter((k) => body[k] !== undefined)
  for (const k of cols) if (!rules[k](body[k], who)) throw new No(400, `That ${k.replace('_path', '').replace('cta_', 'button ').replace('_', ' ')} cannot be saved. Please check it.`)
  return [cols, cols.map((k) => (typeof body[k] === 'boolean' ? Number(body[k]) : body[k]) as string | number | null)]
}
const product = <T extends { available: number }>(p: T) => ({ ...p, available: p.available === 1 })
type Row = { id: string; business: string; available: number }
export interface LostPictures { logo: boolean; photos: number }

export async function handleShop(req: Request, env: ShopEnv): Promise<Response> {
  try {
    return await shop(req, env)
  } catch (e) {
    if (e instanceof No) return Response.json({ error: e.message }, { status: e.status })
    console.error('shop failed', e)
    return Response.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 })
  }
}

async function shop(req: Request, env: ShopEnv): Promise<Response> {
  const url = new URL(req.url)
  const db = env.DB
  const who = await whoIs(env, req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '')
  if (who === 'down') throw new No(503, 'Accounts could not be reached. Please try again.')
  if (!who?.verified) throw new No(401, 'Please sign in again.')
  const [, , , what, id] = url.pathname.split('/')
  const route = `${req.method} ${what}${id ? '/:id' : ''}`

  if (route === 'POST pictures') return Response.json({ path: await addPicture(env, who.id, await bytesOf(req)) })
  const body = req.method === 'POST' ? ((await req.json().catch(() => null)) as Record<string, unknown> | null) : {}
  if (!body || typeof body !== 'object') throw new No(400, 'That could not be read.')

  switch (route) {
    case 'GET mine': {
      const { results } = await db.prepare(`SELECT * FROM businesses WHERE owner = ? ORDER BY created_at`).bind(who.id).all()
      return Response.json({ businesses: results, admin: await adminId(env, who.id), lost: await lostPictures(env, who.id) })
    }
    case 'POST businesses': {
      const [cols, vals] = row(body, BUSINESS, who)
      if (!cols.includes('name')) throw new No(400, 'Give your business a name.')
      const all = ['id', 'owner', 'created_at', 'updated_at', ...cols]
      return Response.json(await db.prepare(`INSERT INTO businesses (${all}) VALUES (${all.map(() => '?')}) RETURNING *`).bind(crypto.randomUUID(), who.id, now(), now(), ...vals).first())
    }
    case 'POST businesses/:id': {
      const [cols, vals] = row(body, BUSINESS, who)
      const b = await db.prepare(`UPDATE businesses SET ${['updated_at', ...cols].map((c) => `${c} = ?`)} WHERE id = ? AND owner = ? RETURNING *`).bind(now(), ...vals, id, who.id).first()
      if (!b) throw new No(404, 'That business is not yours, or it is gone.')
      return Response.json(b)
    }
    case 'GET products': {
      const { results } = await db.prepare(`SELECT p.* FROM products p JOIN businesses b ON b.id = p.business WHERE b.id = ? AND b.owner = ? ORDER BY p.created_at`).bind(url.searchParams.get('business') ?? '', who.id).all<Row>()
      return Response.json(results.map(product))
    }
    case 'POST products': {
      const [cols, vals] = row(body, PRODUCT, who)
      if (!cols.includes('name')) throw new No(400, 'Give it a name.')
      const biz = String(body.business ?? '')
      if (!(await db.prepare(`SELECT 1 AS x FROM businesses WHERE id = ? AND owner = ?`).bind(biz, who.id).first())) throw new No(404, 'That business is not yours, or it is gone.')
      const all = ['id', 'business', 'created_at', ...cols]
      // Counted in the same statement, so two at once cannot both slip under the limit
      const p = await db.prepare(`INSERT INTO products (${all}) SELECT ${all.map(() => '?')} WHERE (SELECT count(*) FROM products WHERE business = ?) < ${PRODUCTS_MAX} RETURNING *`).bind(crypto.randomUUID(), biz, now(), ...vals, biz).first<Row>()
      if (!p) throw new No(409, `A business can list up to ${PRODUCTS_MAX} products`)
      return Response.json(product(p))
    }
    case 'POST products/:id': {
      const [cols, vals] = row(body, PRODUCT, who)
      if (!cols.length) throw new No(400, 'Nothing to save.')
      const p = await db.prepare(`UPDATE products SET ${cols.map((c) => `${c} = ?`)} WHERE id = ? AND business IN (SELECT id FROM businesses WHERE owner = ?) RETURNING *`).bind(...vals, id, who.id).first<Row>()
      if (!p) throw new No(404, 'That product is not yours, or it is gone.')
      return Response.json(product(p))
    }
    case 'DELETE products/:id': {
      const p = await db.prepare(`DELETE FROM products WHERE id = ? AND business IN (SELECT id FROM businesses WHERE owner = ?) RETURNING id`).bind(id, who.id).first()
      if (!p) throw new No(404, 'That product is not yours, or it is gone.')
      return Response.json({ ok: true })
    }
    // A second copy, so either of the two can be replaced or deleted on its own
    case 'POST copies': {
      const from = await env.PICS.get(own(body.path, who))
      if (!from) throw new No(404, 'That picture is gone.')
      return Response.json({ path: await addPicture(env, who.id, await from.arrayBuffer()) })
    }
    case 'DELETE pictures':
      await env.PICS.delete(own(url.searchParams.get('path'), who))
      return Response.json({ ok: true })
    case 'GET all': {
      await admins(env, who)
      const [b, p] = await db.batch([db.prepare(`SELECT * FROM businesses ORDER BY created_at DESC`), db.prepare(`SELECT * FROM products ORDER BY created_at`)])
      const goods = Map.groupBy(p.results as Row[], (x) => x.business)
      return Response.json((b.results as { id: string }[]).map((x) => ({ ...x, products: (goods.get(x.id) ?? []).map(product) })))
    }
    case 'POST review/:id': {
      await admins(env, who)
      const { status, stall, note } = body
      if (status !== 'approved' && status !== 'rejected' && status !== 'suspended') throw new No(400, 'Choose approve, reject or suspend.')
      if (!text(300)(note, who)) throw new No(400, 'That message is too long.')
      const done = await review(env, id, status, stall == null ? null : Number(stall), note as string)
      if (typeof done === 'string') throw new No(409, done)
      return Response.json(done)
    }
  }
  throw new No(404, 'Not found')
}

/**
 * Pictures an owner's businesses name but that are not there: those that could not come along from Supabase, until they
 * are uploaded again or copied after all. By business, and only the ones missing something.
 */
async function lostPictures(env: ShopEnv, uid: string): Promise<Record<string, LostPictures>> {
  const lost: Record<string, LostPictures> = {}
  try {
    const { results } = await env.DB.prepare(`SELECT id AS biz, logo_path AS path, 1 AS logo FROM businesses WHERE owner = ?1 AND logo_path IS NOT NULL
      UNION ALL SELECT p.business, p.image_path, 0 FROM products p JOIN businesses b ON b.id = p.business WHERE b.owner = ?1 AND p.image_path IS NOT NULL`).bind(uid).all<{ biz: string; path: string; logo: number }>()
    if (!results.length) return lost
    const there = new Set((await env.PICS.list({ prefix: `${uid}/` })).objects.map((o) => o.key))
    for (const { biz, path, logo } of results) {
      if (there.has(path)) continue
      const l = (lost[biz] ??= { logo: false, photos: 0 })
      if (logo) l.logo = true
      else l.photos++
    }
    return lost
  } catch (e) {
    // My stall opens without the note rather than not at all
    console.error('pictures could not be checked', e)
    return {}
  }
}

async function admins(env: ShopEnv, who: Login) {
  if (!(await adminId(env, who.id))) throw new No(403, 'Admins only')
}
function own(path: unknown, who: Login): string {
  if (typeof path !== 'string' || !picture(path, who)) throw new No(403, 'That picture is not yours.')
  return path
}

async function bytesOf(req: Request): Promise<ArrayBuffer> {
  if (Number(req.headers.get('content-length')) > PIC_BYTES) throw new No(413, 'That picture is too big.')
  return req.arrayBuffer()
}
async function addPicture(env: ShopEnv, uid: string, bytes: ArrayBuffer): Promise<string> {
  if (bytes.byteLength > PIC_BYTES) throw new No(413, 'That picture is too big.')
  const [a, b, c] = new Uint8Array(bytes)
  if (a !== 0xff || b !== 0xd8 || c !== 0xff) throw new No(400, 'Pictures have to be JPEG.')
  if ((await env.PICS.list({ prefix: `${uid}/`, limit: PICS_MAX })).objects.length >= PICS_MAX) throw new No(409, 'You have too many pictures. Delete some products first.')
  const path = `${uid}/${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}.jpg`
  await env.PICS.put(path, bytes, { httpMetadata: { contentType: 'image/jpeg' } })
  return path
}

export const picUrl = (path: string | null) => (path ? `/api/pic/${path}` : null)
/**
 * Logos, product photos and posts from the feed, for anyone. A new picture always gets a new name, so they can be
 * kept for good. Not so posts: a deleted one is gone from everywhere a day later.
 */
export async function shopPicture(req: Request, env: ShopEnv, ctx: ExecutionContext): Promise<Response> {
  const path = new URL(req.url).pathname.slice('/api/pic/'.length)
  if (!PIC_PATH.test(path) || (req.method !== 'GET' && req.method !== 'HEAD')) return new Response('Not found', { status: 404 })
  const key = new Request(new URL(`/api/pic/${path}`, req.url))
  const kept = await caches.default.match(key)
  if (kept) return kept
  const pic = await env.PICS.get(path)
  if (!pic) return new Response('Not found', { status: 404 })
  const res = new Response(pic.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': path.endsWith('/post.jpg') ? 'public, max-age=86400' : 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', etag: pic.httpEtag } })
  if (req.method === 'GET') ctx.waitUntil(caches.default.put(key, res.clone()))
  return res
}

export interface Reviewed { id: string; owner: string; name: string; status: string; stall: number | null }
/**
 * Approves, rejects or suspends a business and gives it a stall. Returns what is wrong when it cannot.
 * With `telegram`, the id of the admin who pressed the button, only a pending one can be decided, and it is written down.
 */
export async function review(env: AccountEnv, id: string, status: 'approved' | 'rejected' | 'suspended', stall: number | null, note: string, telegram?: number): Promise<Reviewed | string> {
  const slot = status === 'approved' ? stall : null
  if (slot !== null && !stallOk(slot)) return `Number ${slot} is not for rent. Pick 1 to 29 for a stall, or 31 to 56 for a store in Ramhlun North.`
  const db = env.DB
  const was = await db.prepare(`SELECT id, owner, name, status, stall FROM businesses WHERE id = ?`).bind(id).first<Reviewed>()
  if (!was) return 'No such business'
  if (telegram !== undefined) {
    if (was.status === status && was.stall === slot) return was
    if (was.status !== 'pending') return `This profile is already ${was.status}.`
  }
  const taken = () => `${plotName(slot! - 1)} is already taken.`
  if (slot !== null && (await db.prepare(`SELECT 1 AS x FROM businesses WHERE stall = ? AND id <> ?`).bind(slot, id).first())) return taken()
  const set = db.prepare(`UPDATE businesses SET status = ?, stall = ?, note = ?, updated_at = ? WHERE id = ?${telegram === undefined ? '' : ` AND status = 'pending'`} RETURNING id, owner, name, status, stall`).bind(status, slot, note, now(), id)
  try {
    const done = await set.first<Reviewed>()
    if (!done) return 'This profile was already reviewed.'
    if (telegram !== undefined) {
      await db.prepare(`INSERT INTO telegram_business_reviews (business_id, owner, previous_status, new_status, stall, reviewer_telegram_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, was.owner, was.status, status, slot, telegram, now()).run().catch((e) => console.error('Could not note a Telegram review', e))
    }
    return done
  } catch (e) {
    // Two admins gave out the same stall at the same moment
    if (slot !== null && /UNIQUE/.test(String(e))) return taken()
    throw e
  }
}
/** The business a stall request is about, for the Telegram buttons, and which stalls are free. */
export async function forReview(env: AccountEnv, owner: string, biz?: string): Promise<{ business: Reviewed; free: number[] } | null> {
  const cols = `SELECT id, owner, name, status, stall FROM businesses WHERE owner = ?1`
  const business = await (biz ? env.DB.prepare(`${cols} AND id = ?2`).bind(owner, biz) : env.DB.prepare(`${cols} AND status = 'pending' ORDER BY created_at DESC LIMIT 1`).bind(owner)).first<Reviewed>()
  if (!business) return null
  const { results } = await env.DB.prepare(`SELECT stall FROM businesses WHERE stall IS NOT NULL`).all<{ stall: number }>()
  const taken = new Set(results.map((r) => r.stall))
  return { business, free: Array.from({ length: 56 }, (_, i) => i + 1).filter((n) => stallOk(n) && !taken.has(n)) }
}
