import { RUAI_PLATE, type RuaiPhase, setRuaiTables } from '@winter-fest/shared'
import { blip } from './audio.ts'
import { me } from './runtime.ts'
import { collect, dropItem, get, set, toast } from './store.ts'

/** Krismas Ruai, see ruai.ts in shared. The tables are solid while they stand there. */
export function setRuai(ruai: RuaiPhase) {
  setRuaiTables(ruai !== null)
  if (ruai !== get().ruai) set((s) => ({ ruai, modal: !ruai && s.modal?.k === 'ruai' ? null : s.modal }))
}
/** What the server last said is on your plate. */
let had = 0
export function gotPlate(id: string, plate: number) {
  if (id !== get().myId) return
  const was = had
  had = plate
  // Eaten away one dish at a time, or filled at the counter
  const filled = (plate & ~was) !== 0
  if (plate) collect(RUAI_PLATE)
  else if (get().items.includes(RUAI_PLATE)) {
    dropItem(RUAI_PLATE)
    if (was) toast(get().ruai === 'open' ? 'All eaten! Go back to the counter for more.' : 'All eaten!')
  }
  if (!filled || !asked) return
  asked = false
  set({ hold: RUAI_PLATE, armed: false, scope: false, reload: null, modal: null })
  blip('good')
  if (me.pos.y < 1) toast('Your plate is full. Find a seat at a table and enjoy the ruai!')
}
/** Only a plate you just asked for goes into your hands: after a reconnect it waits in the bag. */
let asked = false
export const askedPlate = () => { asked = true; had = 0 }
