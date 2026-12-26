/** The database of logins and businesses (D1), and what reads it to know who someone is. Signing in and up is in auth.ts. */
export interface AccountEnv {
  DB: D1Database
  /** Where the site is, without a slash at the end. Email links go there, and sign-ins are only taken from there. */
  SITE_URL: string
  /** Signs session cookies and email links. Changing it signs everybody out. */
  AUTH_SECRET?: string
  /** Emails go out through Brevo. Without its API key they are printed in the terminal on localhost, and refused elsewhere. */
  BREVO_KEY?: string
  MAIL_FROM?: string
  /** Stand-ins for Brevo and the old Supabase project. Only tests set them. */
  BREVO_API?: string
  SUPABASE_URL?: string
}

export interface Login { id: string; email: string; verified: boolean; claim: string }
/** What Better Auth makes for a session, and nothing like the admin key. */
export const isSession = (token: string) => /^[A-Za-z0-9]{32}$/.test(token)

/** Who a session belongs to. Null when it is no good, 'down' when the database could not be asked. */
export async function whoIs(env: AccountEnv, token: string): Promise<Login | null | 'down'> {
  try {
    const u = await env.DB.prepare(`SELECT u.id, u.email, u.emailVerified AS ok, u.claim FROM session s JOIN "user" u ON u.id = s.userId WHERE s.token = ? AND s.expiresAt > ?`)
      .bind(token, new Date().toISOString()).first<{ id: string; email: string; ok: number; claim: string | null }>()
    return u && { id: u.id, email: u.email.toLowerCase(), verified: u.ok === 1, claim: u.claim ?? '' }
  } catch (e) {
    console.error('accounts could not be read', e)
    return 'down'
  }
}
export const adminId = async (env: AccountEnv, id: string) => (await env.DB.prepare(`SELECT 1 AS x FROM admins WHERE user_id = ?`).bind(id).first()) !== null
/** Is this the session of a signed-in admin? */
export async function isAdmin(env: AccountEnv, token: string): Promise<boolean> {
  const who = await whoIs(env, token)
  return who !== null && who !== 'down' && who.verified && (await adminId(env, who.id).catch(() => false))
}
