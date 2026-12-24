import type { CtaKind } from '@winter-fest/shared'
import { SUPABASE } from '@winter-fest/shared'
import { type Session, createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/account.ts'
import { scanImage } from '../lib/nsfw.ts'

const url = import.meta.env.VITE_SUPABASE_URL || SUPABASE.url
const key = import.meta.env.VITE_SUPABASE_KEY || SUPABASE.key
const hash = new URLSearchParams(location.hash.slice(1))
/** What an email link brought along. Read before the client, which clears the address bar. */
export const arrived = { recovering: hash.get('type') === 'recovery', error: hash.get('error_description') ?? '' }
/** Null until the project's address is filled in. */
export const sb = url && key ? createClient(url, key) : null

export interface Business {
  id: string; owner: string; name: string; tagline: string; about: string; color: string; logo_path: string | null; phone: string; email: string; website: string; instagram: string; category?: string
  contact_name: string; address: string; status: 'pending' | 'approved' | 'rejected' | 'suspended'; stall: number | null; note: string; created_at: string
}
export interface ProductRow { id: string; business: string; name: string; about: string; price_paise: number | null; image_path: string | null; available: boolean; created_at: string; cta_kind?: CtaKind | null; cta_label?: string; cta_url?: string }

export const imageUrl = (path: string) => sb!.storage.from('business').getPublicUrl(path).data.publicUrl

/** Null while it loads, then the session or false. `recovering` is true after a password reset link, until it is used. */
export function useSession() {
  const [session, setSession] = useState<Session | false | null>(sb ? null : false)
  const [recovering, setRecovering] = useState(arrived.recovering)
  useEffect(() => {
    if (!sb) return
    // Signing in here has to reach the game as well
    void supabase()
    const { data } = sb.auth.onAuthStateChange((_, s) => {
      // A refreshed token is the same person, so forms keep what was typed
      setSession((was) => (was && s && was.access_token === s.access_token ? was : (s ?? false)))
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return { session, recovering, recovered: () => { arrived.recovering = false; setRecovering(false) } }
}

/**
 * Shrinks a picked picture to a JPEG, which also drops its location data, and uploads it. With
 * `square`, the picture comes out 1:1: cropped from the middle, or fitted inside on white.
 */
export async function uploadImage(uid: string, file: File, max: number, square?: 'crop' | 'fit'): Promise<string> {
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
  const name = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const path = `${uid}/${name}.jpg`
  const { error } = await sb!.storage.from('business').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw new Error(`The picture did not upload: ${error.message}`)
  return path
}
/** A copy of one of the owner's pictures under a new name, so the copy can be replaced or deleted on its own. Null if it could not be copied. */
export async function copyImage(uid: string, path: string | null): Promise<string | null> {
  if (!path) return null
  const name = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const to = `${uid}/${name}.jpg`
  const { error } = await sb!.storage.from('business').copy(path, to)
  return error ? null : to
}
export const dropImage = (path: string | null) => { if (path) void sb!.storage.from('business').remove([path]) }
