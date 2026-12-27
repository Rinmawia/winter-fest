/**
 * The page's clocks, taken over: everything in the fest moves by performance.now, Date.now and animation
 * frames, so with those in hand every picture can take as long as it needs and still be a thirtieth of a second.
 */
let on = false
let t = 0
let d = 0
let waiting: FrameRequestCallback[] = []
const realNow = performance.now.bind(performance)
const realDate = Date.now.bind(Date)
const realFrame = window.requestAnimationFrame.bind(window)

export function installClock() {
  performance.now = () => (on ? t : realNow())
  Date.now = () => (on ? d : realDate())
  // One asked for before the clock was taken still arrives later, and must wait its turn like the rest
  window.requestAnimationFrame = (f) => (on ? waiting.push(f) : realFrame((at) => { if (on) waiting.push(f); else f(at) }))
}
export const dateNow = realDate
export function takeClock() {
  if (on) return
  t = realNow()
  d = realDate()
  on = true
}
/** Back to real time. What waited goes on by itself. */
export function giveClock() {
  if (!on) return
  on = false
  const all = waiting
  waiting = []
  for (const f of all) realFrame(f)
}
/** The next picture of the screen, by the real clock. */
export const nextPicture = () => new Promise<number>((r) => { realFrame(r) })
export const setDate = (ms: number) => { d = ms }
/** One picture. Everything drawn in it can still be read from the canvas until this returns to the browser. */
export function step(ms: number) {
  t += ms
  d += ms
  const all = waiting
  waiting = []
  for (const f of all) f(t)
}
/** Lets React and the network have their turn. Unlike a timer this is not slowed down in a hidden tab. */
const { port1, port2 } = new MessageChannel()
const turns: (() => void)[] = []
port1.onmessage = () => turns.shift()?.()
export const breathe = () => new Promise<void>((r) => { turns.push(r); port2.postMessage(0) })
