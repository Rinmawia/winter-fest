import { type BizAction, type BizState, DONATION_DEFAULT } from '@winter-fest/shared'
import { create } from 'zustand'
import { send } from './net.ts'

/** Ads, decorations, the stats board, the charity booth, and what is yours. Kept apart from the main store. */
export const useBiz = create<BizState>(() => ({ ads: [], decor: {}, stats: null, donation: DONATION_DEFAULT, discord: '', claimed: [], mine: null }))
export const gotBiz = (m: Partial<BizState> | undefined) => {
  if (!m) return
  const { t: _, ...rest } = m as Partial<BizState> & { t?: string }
  useBiz.setState(rest)
}
export const sendBiz = (a: BizAction) => send({ t: 'biz', ...a })
