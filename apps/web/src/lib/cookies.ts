import { type AvatarLook, NAME_MAX, cleanText, packLook, sanitizeLook, unpackLook } from '@winter-fest/shared'

const YEAR = 60 * 60 * 24 * 365
const read = (k: string) => {
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${k}=`))
  return hit ? decodeURIComponent(hit.slice(k.length + 1)) : null
}
const write = (k: string, v: string) => {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${k}=${encodeURIComponent(v)}; Max-Age=${YEAR}; Path=/; SameSite=Lax${secure}`
}

/** Random secret that ties scores and private snaps to this browser. An account takes over the wallet behind it. */
export function getToken(): string {
  let t = read('wf_token')
  if (!t) {
    // randomUUID needs a secure context; LAN testing over http does not have one.
    t = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
    write('wf_token', t)
  }
  // Have the server set it again: Safari drops script-written cookies after a week, and this one holds paid coins
  void fetch('/api/keep', { method: 'POST' }).catch(() => {})
  return t
}

/** Signed out: the next visitor of this browser starts with an empty wallet. */
export const dropToken = () => write('wf_token', '')
/** What the server calls this browser's wallet. A sign-up carries it, so the email can be opened on another device. */
export async function walletName(): Promise<string> {
  // Only over https, like the sign-up itself
  if (!crypto.subtle) return ''
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(getToken()))
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface Character { name: string; look: AvatarLook }
export function loadCharacter(): Character | null {
  try {
    const raw = read('wf_character')
    if (!raw) return null
    const v = JSON.parse(raw) as { name: string; look: unknown }
    const name = cleanText(v.name, NAME_MAX)
    return name ? { name, look: typeof v.look === 'string' ? unpackLook(v.look) : sanitizeLook(v.look) } : null
  } catch {
    return null
  }
}
export const saveCharacter = (c: Character) => write('wf_character', JSON.stringify({ name: c.name, look: packLook(c.look) }))

export function loadLocal<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(`wf_${k}`)
    return v === null ? d : (JSON.parse(v) as T)
  } catch {
    return d
  }
}
export function saveLocal(k: string, v: unknown) {
  try {
    localStorage.setItem(`wf_${k}`, JSON.stringify(v))
  } catch { /* private mode */ }
}
