import bcrypt from 'bcryptjs'
import { betterAuth } from 'better-auth'
import { APIError, createAuthEndpoint, createAuthMiddleware, createEmailVerificationToken } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { verifyJWT } from 'better-auth/crypto'
import * as z from 'zod'
import type { AccountEnv } from './accounts.ts'
import { sendMail } from './mail.ts'

const DAY = 24 * 60 * 60
/** The Supabase project logins came from. The key is public by design. Only `carry` still asks it anything. */
const OLD = { url: 'https://pxfajbngketspvacskeu.supabase.co', key: 'sb_publishable_6QULs339qK-lf_kHP7XvVw_f7h07E1V' }

/**
 * Everything under /api/auth: sign up, sign in, email links, new passwords. Better Auth does the work, on the
 * tables in migrations/0001_accounts.sql. The page (web lib/login.ts) keeps nothing itself: the session is in a cookie.
 */
export async function handleAuth(req: Request, env: AccountEnv): Promise<Response> {
  if (!env.AUTH_SECRET) {
    console.error('AUTH_SECRET is not set, so nobody can sign in. See docs/accounts.md.')
    return Response.json({ message: 'Signing in is not set up yet.' }, { status: 503 })
  }
  // Better Auth answers before an email is sent and only logs one that failed, but people should know to try again
  let unsent = false
  const res = await login(env, env.AUTH_SECRET, () => { unsent = true }).handler(req)
  return unsent ? Response.json({ message: 'The email could not be sent. Please try again in a few minutes.' }, { status: 502 }) : res
}

function login(env: AccountEnv, secret: string, failed: () => void) {
  const mail = (m: Parameters<typeof sendMail>[1]) => sendMail(env, m).catch((e) => { console.error('email failed', e); failed() })
  return betterAuth({
    appName: 'Winter Fest',
    baseURL: env.SITE_URL,
    basePath: '/api/auth',
    secret,
    // Phones on the same Wi-Fi, for `npm run dev:lan`
    trustedOrigins: env.SITE_URL.startsWith('http://localhost') ? ['http://192.168.*.*:5180'] : [],
    database: env.DB,
    telemetry: { enabled: false },
    // Only what the fest uses is open
    disabledPaths: ['/update-user', '/update-session', '/change-email', '/change-password', '/delete-user', '/list-sessions', '/revoke-session', '/revoke-sessions', '/revoke-other-sessions', '/sign-in/social', '/link-social', '/unlink-account', '/list-accounts', '/account-info', '/get-access-token', '/refresh-token', '/send-verification-email', '/verify-password'],
    user: { additionalFields: { claim: { type: 'string', required: false } } },
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      // bcrypt reads no further than this
      maxPasswordLength: 72,
      revokeSessionsOnPasswordReset: true,
      // The passwords from Supabase are bcrypt, so the new ones are too
      password: { hash: (p) => bcrypt.hash(p, 10), verify: ({ hash, password }) => bcrypt.compare(password, hash) },
      sendResetPassword: ({ user, url, token }) => {
        const back = new URL(new URL(url).searchParams.get('callbackURL') || '/', env.SITE_URL)
        back.searchParams.set('reset', token)
        return mail({ to: user.email, subject: 'Choose a new password', text: 'Someone asked for a new password for your Winter Fest ID.', button: 'Choose a new password', link: back.href, after: 'The link works for one hour. If it was not you, you can ignore this email.' })
      },
      // Whoever can open the reset link has the mailbox, which is all a confirmation shows
      onPasswordReset: async ({ user }) => { await env.DB.prepare(`UPDATE "user" SET emailVerified = 1 WHERE id = ?`).bind(user.id).run() },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: DAY,
      sendVerificationEmail: ({ user, url }) => mail({ to: user.email, subject: 'Confirm your email', text: 'Welcome to Winter Fest! Confirm your email and your coins are waiting.', button: 'Confirm my email', link: url, after: 'The link works for one day. If you did not sign up, you can ignore this email.' }),
    },
    // Many players here share one address with their mobile network, so these are wider than the usual 3
    rateLimit: {
      enabled: true, storage: 'database', window: 60, max: 100,
      customRules: { '/get-session': false, '/sign-in/email': { window: 60, max: 30 }, '/sign-up/email': { window: 60, max: 20 }, '/request-password-reset': { window: 60, max: 10 }, '/reset-password': { window: 60, max: 20 }, '/carry': { window: 60, max: 60 } },
    },
    advanced: { cookiePrefix: 'wf', database: { generateId: 'uuid' }, ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    hooks: {
      // Signing up again before confirming starts over, so the last password typed is the one that counts,
      // and an ID somebody else made with your address goes away when you make yours. It cannot own anything yet.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/verify-email') return anyLink(ctx.query?.token, secret)
        const { email, password } = (ctx.body ?? {}) as { email?: unknown; password?: unknown }
        if (ctx.path !== '/sign-up/email' || typeof email !== 'string' || typeof password !== 'string' || password.length < 8 || password.length > 72) return
        await env.DB.prepare(`DELETE FROM "user" WHERE email = ? AND emailVerified = 0 AND NOT EXISTS (SELECT 1 FROM businesses WHERE owner = "user".id)`).bind(email.toLowerCase()).run()
      }),
    },
    plugins: [{ id: 'carry', endpoints: { carry: carry(env) } }],
  })
}

/**
 * Better Auth ties a confirmation link to one sign-up. Signing up again starts over, so every link sent before stopped
 * working, even when the second email was held back and the first was all they had. A link shows who has the mailbox,
 * so for its day it confirms whichever sign-up that address has now.
 */
async function anyLink(token: unknown, secret: string) {
  const from = typeof token === 'string' ? await verifyJWT<{ email?: unknown; updateTo?: unknown; exp?: number }>(token, secret) : null
  if (typeof from?.email !== 'string' || from.updateTo || !from.exp) return
  const left = from.exp - Math.floor(Date.now() / 1000)
  if (left > 0) return { context: { query: { token: await createEmailVerificationToken(secret, from.email, undefined, left) } } }
}

/**
 * Keeps people signed in through the move from Supabase. Their browser still holds a Supabase login; Supabase says
 * who that is, and the same person gets a session here. Can go once Supabase is switched off.
 */
const carry = (env: AccountEnv) => createAuthEndpoint('/carry', { method: 'POST', body: z.object({ refresh: z.string().min(1).max(4000) }) }, async (ctx) => {
  const r = await fetch(`${env.SUPABASE_URL ?? OLD.url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST', headers: { apikey: OLD.key, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: ctx.body.refresh }), signal: AbortSignal.timeout(8000),
  }).catch(() => null)
  // The browser tries again another time. 402 is Supabase holding the project back over its download limit
  if (!r || r.status >= 500 || r.status === 429 || r.status === 402) throw new APIError('SERVICE_UNAVAILABLE', { message: 'The old login could not be checked.' })
  const old = r.ok ? ((await r.json().catch(() => null)) as { user?: { id?: string } } | null) : null
  const user = old?.user?.id ? await ctx.context.internalAdapter.findUserById(old.user.id) : null
  if (!user?.emailVerified) throw new APIError('UNAUTHORIZED', { message: 'Please sign in again.' })
  const session = await ctx.context.internalAdapter.createSession(user.id)
  await setSessionCookie(ctx, { session, user })
  return ctx.json({ ok: true })
})
