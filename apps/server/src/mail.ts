import type { AccountEnv } from './accounts.ts'

const MINUTE = 60_000
/** One email a minute to an address, and this many a day. */
const A_DAY = 8

export interface Mail { to: string; subject: string; text: string; button: string; link: string; after: string }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** Sends one email with one button. Throws when it did not go out; an address that just got one is quietly left alone. */
export async function sendMail(env: AccountEnv, m: Mail): Promise<void> {
  const now = Date.now()
  // Counted and noted in one statement, so two requests at once cannot both slip through
  const noted = await env.DB.prepare(`INSERT INTO mails (email, ts) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM mails WHERE email = ?1 AND ts > ?3) AND (SELECT count(*) FROM mails WHERE email = ?1 AND ts > ?4) < ?5`)
    .bind(m.to, now, now - MINUTE, now - 24 * 60 * MINUTE, A_DAY).run()
  if (!noted.meta.changes) return console.log('an email was held back: that address just got one')
  try {
    if (!env.BREVO_KEY) {
      if (!env.SITE_URL.startsWith('http://localhost')) throw new Error('BREVO_KEY is not set')
      return console.log(`email to ${m.to}: ${m.subject}\n${m.link}`)
    }
    const r = await fetch(`${env.BREVO_API ?? 'https://api.brevo.com'}/v3/smtp/email`, {
      method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'content-type': 'application/json', accept: 'application/json' }, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        sender: { name: 'Winter Fest', email: env.MAIL_FROM ?? 'no-reply@tlangmi.co' }, to: [{ email: m.to }], subject: m.subject,
        textContent: `${m.text}\n\n${m.link}\n\n${m.after}`,
        htmlContent: `<div style="font:16px/1.5 system-ui,sans-serif;color:#16202c;max-width:480px;margin:0 auto;padding:24px"><h1 style="font-size:20px;margin:0 0 12px">${esc(m.subject)}</h1><p>${esc(m.text)}</p><p style="margin:24px 0"><a href="${esc(m.link)}" style="background:#c1121f;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px;display:inline-block">${esc(m.button)}</a></p><p style="color:#5b6673;font-size:14px">${esc(m.after)}</p></div>`,
      }),
    })
    if (!r.ok) throw new Error(`Brevo said ${r.status}: ${(await r.text()).slice(0, 200)}`)
  } catch (e) {
    // It did not arrive, so they may ask again at once
    await env.DB.prepare(`DELETE FROM mails WHERE email = ? AND ts = ?`).bind(m.to, now).run()
    throw e
  }
  await env.DB.prepare(`DELETE FROM mails WHERE ts < ?`).bind(now - 24 * 60 * MINUTE).run()
}
