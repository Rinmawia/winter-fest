import { supabase, type SupabaseEnv } from './stalls.ts'

export interface Login { id: string; email: string; verified: boolean; claim: string }
/** Who an access token belongs to. Null when it is no good, 'down' when Supabase could not be asked. */
export async function whoIs(env: SupabaseEnv, token: string): Promise<Login | null | 'down'> {
  const sb = supabase(env)
  if (!sb) return null
  const r = await fetch(`${sb.url}/auth/v1/user`, { headers: { apikey: sb.key, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }).catch(() => null)
  if (!r || r.status >= 500 || r.status === 429) return 'down'
  if (!r.ok) return null
  const u = (await r.json().catch(() => null)) as { id?: string; email?: string; email_confirmed_at?: string | null; user_metadata?: { claim?: unknown } } | null
  if (!u?.id || !u.email) return null
  return { id: u.id, email: u.email.toLowerCase(), verified: Boolean(u.email_confirmed_at), claim: String(u.user_metadata?.claim ?? '') }
}
