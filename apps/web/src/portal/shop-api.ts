import type { CtaKind } from '@winter-fest/shared'
import { useEffect, useState } from 'react'
import { type Session, again, arrived, getSession, onSession } from '../lib/login.ts'
import { scanImage } from '../lib/nsfw.ts'

/** My stall and Admin talk to shop.ts on the server, which decides what each account may see and change. */
export async function shop<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object | Blob): Promise<T> {
  const token = (await getSession())?.token
  const r = await fetch(`/api/shop/${path}`, {
    method, headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': body instanceof Blob ? body.type : 'application/json' }) },
    body: body instanceof Blob ? body : body && JSON.stringify(body),
  }).catch(() => null)
  const got = (await r?.json().catch(() => null)) as (T & { error?: string }) | null
  // Signed out somewhere else, so the page asks for the password again
  if (r?.status === 401) void again().catch(() => {})
  if (!r?.ok) throw new Error(got?.error ?? 'We could not be reached. Check your connection and try again.')
  return got as T
}

export interface Business {
  id: string; owner: string; name: string; tagline: string; about: string; color: string; logo_path: string | null; phone: string; email: string; website: string; instagram: string; category?: string
  contact_name: string; address: string; status: 'pending' | 'approved' | 'rejected' | 'suspended'; stall: number | null; note: string; created_at: string
}
export interface ProductRow { id: string; business: string; name: string; about: string; price_paise: number | null; image_path: string | null; available: boolean; created_at: string; cta_kind?: CtaKind | null; cta_label?: string; cta_url?: string }

/** Pictures of a business that did not come along when the database moved, see shop.ts. */
export interface LostPictures { logo: boolean; photos: number }

export const imageUrl = (path: string) => `/api/pic/${path}`

/** Null while it loads, then the session or false. `resetting` is true after a password reset link, until it is used. */
export function useSession() {
  const [session, setSession] = useState<Session | false | null>(null)
  const [resetting, setResetting] = useState(arrived.reset !== '')
  useEffect(() => {
    const stop = onSession((s) => setSession(s ?? false))
    // When the server cannot be asked, offer the form rather than wait for ever
    void getSession().then((s) => setSession((was) => was ?? s ?? false))
    return stop
  }, [])
  return { session, resetting, done: () => { arrived.reset = ''; setResetting(false) } }
}

/**
 * Shrinks a picked picture to a JPEG, which also drops its location data, and uploads it. With
 * `square`, the picture comes out 1:1: cropped from the middle, or fitted inside on white.
 */
export async function uploadImage(file: File, max: number, square?: 'crop' | 'fit'): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That file is not a picture this browser can read. Try a JPG or PNG.') })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  if (square) {
    const side = square === 'crop' ? Math.min(bmp.width, bmp.height) : Math.max(bmp.width, bmp.height)
    c.width = c.height = Math.max(1, Math.round(Math.min(max, side)))
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    const s = c.width / side
    g.drawImage(bmp, (c.width - bmp.width * s) / 2, (c.height - bmp.height * s) / 2, bmp.width * s, bmp.height * s)
  } else {
    c.width = Math.max(1, Math.round(bmp.width * k))
    c.height = Math.max(1, Math.round(bmp.height * k))
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(bmp, 0, 0, c.width, c.height)
  }
  if (!(await scanImage(c))) throw new Error('That picture looks like it has nudity or adult content, so it cannot be used. Please pick another one.')
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.84))
  if (!blob) throw new Error('The picture could not be prepared.')
  return (await shop<{ path: string }>('POST', 'pictures', blob).catch((e: Error) => { throw new Error(`The picture did not upload: ${e.message}`) })).path
}
/** A copy of one of the owner's pictures under a new name, so the copy can be replaced or deleted on its own. Null if it could not be copied. */
export const copyImage = async (path: string | null) => (path ? shop<{ path: string }>('POST', 'copies', { path }).then((r) => r.path, () => null) : null)
export const dropImage = (path: string | null) => { if (path) void shop('DELETE', `pictures?path=${encodeURIComponent(path)}`).catch(() => {}) }
