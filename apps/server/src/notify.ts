/** Phone alerts for admins, through a Telegram bot. See README for the two env keys. */
export interface TelegramEnv {
  TELEGRAM_BOT?: string
  TELEGRAM_CHAT?: string
  TELEGRAM_WEBHOOK_SECRET?: string
  TELEGRAM_ADMIN_IDS?: string
  TELEGRAM_APPROVAL_SECRET?: string
}

export interface TelegramButton {
  text: string
  callback_data?: string
  url?: string
}

export type TelegramAction =
  | { kind: 'topup'; id: string }
  | { kind: 'charity'; id: string }
  | { kind: 'stall'; owner: string; slot: number; biz?: string }

/** True when both keys are set, so the admin page can show whether phone alerts work. */
export const telegramOn = (env: TelegramEnv) => Boolean(env.TELEGRAM_BOT?.trim() && env.TELEGRAM_CHAT?.trim())
export const telegramApprovalsOn = (env: TelegramEnv) => Boolean(
  telegramOn(env) && env.TELEGRAM_WEBHOOK_SECRET?.trim() && env.TELEGRAM_APPROVAL_SECRET?.trim()
  && (env.TELEGRAM_ADMIN_IDS?.trim() || Number(env.TELEGRAM_CHAT) > 0),
)

/** Posts to Telegram. Callers use the Worker context's waitUntil so requests survive the game event. */
export function telegram(env: TelegramEnv, text: string, buttons?: TelegramButton[][]): Promise<void> {
  const bot = env.TELEGRAM_BOT?.trim()
  const chat = env.TELEGRAM_CHAT?.trim()
  if (!bot || !chat) return Promise.resolve()
  const reply_markup = buttons?.length ? { inline_keyboard: buttons } : undefined
  return fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true, ...(reply_markup && { reply_markup }) }),
  }).then((r) => {
    if (!r.ok) console.error('Telegram said', r.status, text.slice(0, 60))
  }, (e) => console.error('Telegram failed', e, text.slice(0, 60)))
}

/** Checks that a Telegram callback came from the configured alerts chat and an allowed admin. */
export function telegramAdmin(env: TelegramEnv, chat: string | number, user: string | number): boolean {
  if (String(chat) !== env.TELEGRAM_CHAT?.trim()) return false
  const allow = env.TELEGRAM_ADMIN_IDS?.split(',').map((id) => id.trim()).filter(Boolean) ?? []
  if (allow.length) return allow.includes(String(user))
  // A private chat's id is also the user's id. Groups need an explicit admin ID allowlist.
  const privateChat = Number(env.TELEGRAM_CHAT)
  return Number.isSafeInteger(privateChat) && privateChat > 0 && String(user) === String(privateChat)
}

export async function telegramApi(env: TelegramEnv, method: string, body: Record<string, unknown>): Promise<void> {
  const bot = env.TELEGRAM_BOT?.trim()
  if (!bot) return
  const r = await fetch(`https://api.telegram.org/bot${bot}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }).catch((e) => { console.error('Telegram API failed', method, e); return null })
  if (r && !r.ok) console.error('Telegram API said', method, r.status)
}
