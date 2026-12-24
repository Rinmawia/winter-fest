import { type ServerMsg, type ThlengState, nameOf, setThlengTables } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { reveal, set, toast } from './store.ts'

/** Dawhthlak Zan, see thleng.ts in shared. The tables are solid while they stand there. */
export function setThleng(thleng: ThlengState) {
  setThlengTables(thleng.phase !== null)
  set((s) => ({ thleng, modal: !thleng.phase && s.modal?.k === 'thleng' ? null : s.modal }))
}
export function gotThleng({ mine, gift }: Extract<ServerMsg, { t: 'myThleng' }>) {
  set((s) => {
    if (mine && !s.myThleng && !mine.gift) { blip('good'); toast('Your plate is on the table') }
    return { myThleng: mine }
  })
  if (!gift) return
  set({ modal: null })
  reveal({ kind: 'gift', key: gift.key, coins: gift.coins, title: gift.key ? nameOf(gift.key) : `${gift.coins} coins`, sub: 'From your Dawhthlak Thleng', rare: true })
}
