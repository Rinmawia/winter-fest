import { HOUR, TLANG, TLANG_CLOSES, TLANG_FOOT, TLANG_GATE, TLANG_OPENS, hill, istDay, tlangGate, tlangLeft, tlangOpen } from '@winter-fest/shared'
import { hopOff } from './actions.ts'
import { blip } from './audio.ts'
import { leaveSeat, seat } from './fun.ts'
import { me, ride, serverNow } from './runtime.ts'
import { toast } from './store.ts'

/** Another time for the gate only, on your own machine: `?tlang=20:59`. The server keeps to the real one. */
const wanted = import.meta.env.DEV ? /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('tlang') ?? '') : null
let shift: number | null = null
export function tlangNow(): number {
  const now = serverNow()
  if (!wanted) return now
  shift ??= istDay(now) + (Number(wanted[1]) + Number(wanted[2]) / 60) * HOUR - now
  return now + shift
}

const MINUTE = 60_000
/** Minutes before closing at which people on the hill are told. */
const WARN = [15, 5, 1]
let left = Infinity
let told = 0
/** Every step: opens and closes the gate, and at closing time brings you down if you are still up there. */
export function stepTlang() {
  const now = tlangNow()
  const open = (tlangGate.open = tlangOpen(now))
  const up = me.pos.z > TLANG.z0
  if (open) {
    const was = left
    left = tlangLeft(now) / MINUTE
    const m = WARN.find((k) => was > k && left <= k)
    if (up && m && was < Infinity) toast(`Sakawrhmuituai Tlang closes in ${m === 1 ? 'a minute' : `${m} minutes`}. You will be taken back down to the gate.`)
    return
  }
  left = Infinity
  if (up) {
    if (seat.on) leaveSeat(true)
    hopOff()
    ride.v = 0
    const x = TLANG_FOOT.x + (Math.random() - 0.5) * 5
    const z = TLANG_FOOT.z - Math.random() * 1.5
    me.pos.set(x, hill(x, z), z)
    me.ry = Math.PI
    blip('good')
    toast(`Sakawrhmuituai Tlang is closed for the night, so you are back at its gate. It opens again at ${TLANG_OPENS}.`)
  } else if (me.pos.z > TLANG.z0 - 1.2 && Math.abs(me.pos.x - TLANG_GATE.x) < TLANG_GATE.half && performance.now() - told > 8000) {
    told = performance.now()
    toast(`Sakawrhmuituai Tlang closed at ${TLANG_CLOSES}. It opens at ${TLANG_OPENS}.`)
  }
}
