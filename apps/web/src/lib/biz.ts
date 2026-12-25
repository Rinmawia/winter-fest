import { type BizAction, type BizState, DONATION_DEFAULT } from '@winter-fest/shared'
import { create } from 'zustand'
import { authToken } from './account.ts'
import { loadLocal } from './cookies.ts'
import { send } from './net.ts'
import { toast } from './store.ts'

/** Ads, decorations, the stats board, the charity booth, and what is yours. Kept apart from the main store. */
export const useBiz = create<BizState>(() => ({ ads: [], decor: {}, stats: null, donation: DONATION_DEFAULT, apiSold: 0, apiRaised: 0, sponsor: null, discord: '', claimed: [], donations: [], mine: null, liked: null }))
export const gotBiz = (m: Partial<BizState> | undefined) => {
  if (!m) return
  const { t: _, ...rest } = m as Partial<BizState> & { t?: string }
  useBiz.setState(rest)
}
export const sendBiz = (a: BizAction) => send({ t: 'biz', ...a })

/** For admins: top-ups and stall requests still waiting, shown on the phone's Admin app. Null for everyone else. */
export const useAdminWaiting = create<{ topups: number; stalls: number; charity: number } | null>(() => null)
/** Same name the admin page keeps its key under. */
export const ADMIN_KEY = 'wf_admin_key'

/** Tells the server this player is an admin, so new top-ups and stall requests reach their in-game phone. */
export async function adminHello() {
  if (!loadLocal('admin', false)) return
  const token = sessionStorage.getItem(ADMIN_KEY) || (await authToken())
  if (token) sendBiz({ do: 'admin', token })
}
export function gotAdminAlert(m: { text?: string; topups: number; stalls: number; charity?: number }) {
  const before = useAdminWaiting.getState()
  const charity = m.charity ?? 0
  useAdminWaiting.setState({ topups: m.topups, stalls: m.stalls, charity }, true)
  if (m.text) {
    toast(`Admin: ${m.text}`)
    navigator.vibrate?.([80, 60, 80])
  } else if (!before && m.topups + m.stalls + charity > 0) {
    toast(`Admin: ${[m.topups && `${m.topups} top-up${m.topups > 1 ? 's' : ''}`, m.stalls && `${m.stalls} stall request${m.stalls > 1 ? 's' : ''}`, charity && `${charity} donation${charity > 1 ? 's' : ''}`].filter(Boolean).join(', ')} waiting`)
  }
}
