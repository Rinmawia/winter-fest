/** Phone alerts for admins, through a Telegram bot. See README for the two env keys. */
export interface TelegramEnv {
  TELEGRAM_BOT?: string
  TELEGRAM_CHAT?: string
}

/** True when both keys are set, so the admin page can show whether phone alerts work. */
export const telegramOn = (env: TelegramEnv) => Boolean(env.TELEGRAM_BOT?.trim() && env.TELEGRAM_CHAT?.trim())

/**
 * Posts a message to the admin's Telegram. Fire and forget: the game never waits on it, and a failed
 * send only leaves a log line.
 */
export function telegram(env: TelegramEnv, text: string): void {
  const bot = env.TELEGRAM_BOT?.trim()
  const chat = env.TELEGRAM_CHAT?.trim()
  if (!bot || !chat) return
  void fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
  }).then((r) => {
    if (!r.ok) console.error('Telegram said', r.status, text.slice(0, 60))
  }, (e) => console.error('Telegram failed', e, text.slice(0, 60)))
}
