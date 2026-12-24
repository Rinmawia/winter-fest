import { type CameFrom, readAgent, sourceName } from '@winter-fest/shared'

/** What this tab tells the game server for the visit numbers in Admin. Nothing here says who somebody is. */
const store = (k: string, v?: string) => {
  try {
    if (v !== undefined) sessionStorage.setItem(k, v)
    return sessionStorage.getItem(k)
  } catch { return null }
}
const host = (url: string) => { try { return new URL(url).hostname } catch { return '' } }

/** The site or app that brought them: a utm_source in the link, else the page before this one. */
function source(br: string): string {
  const q = new URLSearchParams(location.search)
  const src = sourceName(q.get('utm_source') ?? q.get('ref') ?? (host(document.referrer) === location.hostname ? '' : host(document.referrer)))
  // Links opened inside these apps often come without saying where from
  return src === 'Direct' && (br === 'Instagram' || br === 'Facebook') ? br : src
}
export function cameFrom(): CameFrom {
  const agent = readAgent(navigator.userAgent, navigator.maxTouchPoints > 1)
  // Kept from the first page of the tab: a reload or a sign-in link would lose it
  const src = store('wf_src') ?? store('wf_src', source(agent.br)) ?? source(agent.br)
  const app = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true
  return { ...agent, src, app, first: store('wf_went') !== '1' }
}
/** Once a tab, when the page opens. */
export function pageOpened() {
  const from = cameFrom()
  if (store('wf_opened') === '1') return
  store('wf_opened', '1')
  void fetch('/api/open', { method: 'POST', body: JSON.stringify(from), keepalive: true }).catch(() => {})
}
/** The server let this tab in, so it has been counted. */
export const wentIn = () => void store('wf_went', '1')
